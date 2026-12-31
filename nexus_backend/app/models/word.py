"""Génération des Word à partir des modèles de l'organisation, sans dépendance ajoutée.

Document signé (lot 6) ou procuration (lot 7, sans signature dans NEXUS : elle se signe à la main).

Le modèle est un .docx qui contient au moins `{{corps}}`. Balises reconnues, dans le corps du
document, les en-têtes et les pieds de page :

| Balise | Remplacée par |
| --- | --- |
| `{{corps}}` | les rubriques du texte validé : titre en gras, le texte (un paragraphe par ligne, une puce par ligne pour une liste), puis ses tableaux |
| `{{<bloc>}}` | la rubrique dont le `word_block` porte ce nom (ex. `{{membres}}`), à la place de `{{corps}}` (décision D12) |
| `{{titre}}`, `{{organisation}}`, `{{mandat}}`, `{{commission}}`, `{{version}}` | le contexte |
| `{{reference}}`, `{{code}}`, `{{date}}`, `{{signataire}}`, `{{fonction}}` | la signature |
| `{{signature}}` | le bloc de signature (texte et tracé), dans le corps du document seulement |

Sans `{{signature}}`, le bloc est ajouté juste après le texte ; sans signature (procuration), la
balise est retirée. `extra` ajoute des balises propres au document (celles de la procuration).
Une balise inconnue reste telle quelle. Word découpe souvent une balise en plusieurs morceaux : le paragraphe qui en contient une
est réécrit d'un seul tenant, avec la mise en forme de son premier morceau.
"""

import html
import io
import re
import struct
import zipfile
from dataclasses import dataclass, field

from app.core.config import settings

_MAX_XML = 30 * 1024 * 1024

_REL_IMAGE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
_RELS_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types"
_IMAGE_ID = "rIdNexusSignature"
_IMAGE_PATH = "media/nexus-signature.png"
# Largeur du tracé dans le Word : 5 cm (en EMU, 360 000 par centimètre).
_IMAGE_WIDTH = 5 * 360_000

# Un paragraphe sans paragraphe imbriqué (ceux des zones de texte sont traités à part).
_PARAGRAPH = re.compile(r"<w:p(?=[\s>])[^>]*(?<!/)>(?:(?!<w:p[\s>]).)*?</w:p>", re.S)
_TEXT = re.compile(r"<w:t(?:\s[^>]*)?>(.*?)</w:t>", re.S)
_TAG = re.compile(r"\{\{\s*([a-z][a-z0-9_]*)\s*\}\}")
# Caractères interdits en XML 1.0.
_INVALID_XML = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]")


class WordError(Exception):
    """Le modèle ne peut pas servir (fichier abîmé ou sans `{{corps}}`)."""


@dataclass(frozen=True)
class Section:
    title: str
    body: str
    # « list » : une puce par ligne.
    style: str = "normal"
    # Balise de bloc du gabarit (ex. « membres ») ; absente du gabarit : la rubrique va dans {{corps}}.
    block: str = ""
    # Tableaux écrits après le texte : { "columns": [...], "numeric": [...], "rows": [[...]] }.
    tables: list[dict] = field(default_factory=list)


@dataclass(frozen=True)
class SignaturePart:
    reference: str
    code: str
    # Date de la signature en toutes lettres : « 28 décembre 2026 ».
    date: str
    signer: str
    role: str
    # Tracé de la signature (PNG).
    image: bytes


@dataclass(frozen=True)
class WordContent:
    title: str
    organisation: str
    mandate: str
    commission: str
    version: int | None
    # Une partie sans titre n'a que son texte.
    sections: list[Section]
    signature: SignaturePart | None = None
    # Balises supplémentaires : { "mandant": "Lina Moreau", … }.
    extra: dict[str, str] = field(default_factory=dict)


def png_size(content: bytes) -> tuple[int, int] | None:
    """Largeur et hauteur d'une image PNG, ou None si ce n'en est pas une."""
    if len(content) < 24 or content[:8] != b"\x89PNG\r\n\x1a\n" or content[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", content[16:24])
    return (width, height) if width and height else None


def render(template: bytes, content: WordContent) -> bytes:
    """Le Word rempli, prêt à être déposé ou téléchargé."""
    try:
        source = zipfile.ZipFile(io.BytesIO(template))
        names = source.namelist()
        document = _read(source, "word/document.xml")
    except (zipfile.BadZipFile, KeyError, RuntimeError, NotImplementedError, OSError, EOFError) as error:
        raise WordError("Le modèle Word est illisible.") from error
    if "{{corps}}" not in re.sub(r"<[^>]*>", "", document):
        raise WordError("La balise {{corps}} est introuvable dans le modèle.")

    values = _values(content)
    replaced = {"word/document.xml": _fill_document(document, content, values)}
    for name in names:
        if re.fullmatch(r"word/(header|footer)\d*\.xml", name):
            replaced[name] = _fill_text(_read(source, name), values | {"signature": ""})

    if content.signature is not None:  # le tracé est une image du paquet Word
        rels_name = "word/_rels/document.xml.rels"
        rels = _read(source, rels_name) if rels_name in names else f'<Relationships xmlns="{_RELS_NS}"></Relationships>'
        replaced[rels_name] = _add_image_relation(rels)
        types = _read(source, "[Content_Types].xml") if "[Content_Types].xml" in names else ""
        replaced["[Content_Types].xml"] = _add_png_type(types)

    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as target:
        for info in source.infolist():
            if info.filename == f"word/{_IMAGE_PATH}":
                continue
            data = replaced.pop(info.filename).encode("utf-8") if info.filename in replaced else source.read(info)
            target.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
        for name, data in replaced.items():  # fichiers absents du modèle
            target.writestr(name, data.encode("utf-8"))
        if content.signature is not None:
            target.writestr(f"word/{_IMAGE_PATH}", content.signature.image)
    return output.getvalue()


def _read(archive: zipfile.ZipFile, name: str) -> str:
    with archive.open(name) as stream:
        data = stream.read(_MAX_XML + 1)
    if len(data) > _MAX_XML:
        raise WordError("Le modèle Word est trop volumineux.")
    return data.decode("utf-8", errors="replace")


def _values(content: WordContent) -> dict[str, str]:
    """Valeurs des balises de texte. Sans signature, celles de la signature viennent de `extra`
    (la procuration y met `date` et `fonction`)."""
    signature = content.signature
    values = {"reference": "", "code": "", "date": "", "signataire": "", "fonction": ""}
    values |= content.extra
    values |= {
        "titre": content.title,
        "organisation": content.organisation,
        "mandat": content.mandate,
        "commission": content.commission,
        "version": str(content.version) if content.version else "",
    }
    if signature is not None:
        values |= {
            "reference": signature.reference,
            "code": signature.code,
            "date": signature.date,
            "signataire": signature.signer,
            "fonction": signature.role,
        }
    return values


def tags_in(template: bytes) -> set[str]:
    """Balises présentes dans le corps du gabarit (sans les accolades)."""
    try:
        document = _read(zipfile.ZipFile(io.BytesIO(template)), "word/document.xml")
    except (zipfile.BadZipFile, KeyError, RuntimeError, NotImplementedError, OSError, EOFError, WordError):
        return set()
    return set(_TAG.findall(re.sub(r"<[^>]*>", "", document)))


# ── Paragraphes ──


def _escape(value: str) -> str:
    return html.escape(_INVALID_XML.sub("", value), quote=False)


def _paragraph_text(paragraph: str) -> str:
    return "".join(html.unescape(part) for part in _TEXT.findall(paragraph))


def _parts(paragraph: str) -> tuple[str, str, str]:
    """Balise ouvrante, propriétés du paragraphe, propriétés du premier morceau de texte."""
    opening = re.match(r"<w:p[^>]*>", paragraph)
    assert opening is not None
    rest = paragraph[opening.end():]
    # Le paragraphe peut être recopié plusieurs fois : ses identifiants ne doivent pas l'être.
    tag = re.sub(r'\s(?:w14:paraId|w14:textId|w:rsid\w*)="[^"]*"', "", opening.group(0))
    ppr = re.search(r"<w:pPr>.*?</w:pPr>|<w:pPr/>", rest, re.S)
    runs = rest[ppr.end():] if ppr and ppr.start() == 0 else rest
    rpr = re.search(r"<w:rPr>.*?</w:rPr>", runs, re.S)
    return tag, ppr.group(0) if ppr else "", rpr.group(0) if rpr else ""


def _run(text: str, rpr: str) -> str:
    """Un morceau de texte ; un retour à la ligne devient un saut de ligne Word."""
    lines = text.split("\n")
    inner = "<w:br/>".join(f'<w:t xml:space="preserve">{_escape(line)}</w:t>' for line in lines)
    return f"<w:r>{rpr}{inner}</w:r>"


def _bold(rpr: str) -> str:
    if not rpr:
        return "<w:rPr><w:b/></w:rPr>"
    if "<w:b/>" in rpr or "<w:b " in rpr:
        return rpr
    return rpr.replace("<w:rPr>", "<w:rPr><w:b/>", 1)


def _replace_tags(text: str, values: dict[str, str]) -> str:
    return _TAG.sub(lambda match: values.get(match.group(1), match.group(0)), text)


def _fill_text(xml: str, values: dict[str, str]) -> str:
    """Remplace les balises de texte, paragraphe par paragraphe."""

    def fill(match: re.Match[str]) -> str:
        paragraph = match.group(0)
        text = _paragraph_text(paragraph)
        if not _TAG.search(text):
            return paragraph
        opening, ppr, rpr = _parts(paragraph)
        return f"{opening}{ppr}{_run(_replace_tags(text, values), rpr)}</w:p>"

    return _PARAGRAPH.sub(fill, xml)


def _fill_document(xml: str, content: WordContent, values: dict[str, str]) -> str:
    present = set(_TAG.findall(re.sub(r"<[^>]*>", "", xml)))
    has_signature_tag = "signature" in present
    # Rubriques placées à leur balise de bloc, si le gabarit la contient ; les autres dans {{corps}}.
    reserved = set(values) | {"corps", "signature"}
    blocks: dict[str, list[Section]] = {}
    body: list[Section] = []
    for section in content.sections:
        if section.block and section.block in present and section.block not in reserved:
            blocks.setdefault(section.block, []).append(section)
        else:
            body.append(section)
    special = ["corps", "signature", *blocks]
    splitter = re.compile("(" + "|".join(re.escape("{{" + name + "}}") for name in special) + ")")
    done: set[str] = set()

    def fill(match: re.Match[str]) -> str:
        paragraph = match.group(0)
        text = _paragraph_text(paragraph)
        if not _TAG.search(text):
            return paragraph
        opening, ppr, rpr = _parts(paragraph)
        normalised = _TAG.sub(lambda m: "{{" + m.group(1) + "}}", text)
        output: list[str] = []
        # Le texte autour d'une balise de bloc garde son propre paragraphe.
        for piece in splitter.split(normalised):
            name = piece[2:-2] if piece.startswith("{{") and piece.endswith("}}") else ""
            if name == "corps":
                if "corps" not in done:
                    done.add("corps")
                    output.extend(_body(body, opening, ppr, rpr))
                    if not has_signature_tag and content.signature:
                        output.extend(_signature_block(content.signature, opening, ppr, rpr))
            elif name == "signature":
                if content.signature:
                    output.extend(_signature_block(content.signature, opening, ppr, rpr))
            elif name in blocks:
                if name not in done:
                    done.add(name)
                    output.extend(_body(blocks[name], opening, ppr, rpr))
            elif piece.strip():
                output.append(f"{opening}{ppr}{_run(_replace_tags(piece, values), rpr)}</w:p>")
        return "".join(output)

    return _PARAGRAPH.sub(fill, xml)


def _body(sections: list[Section], opening: str, ppr: str, rpr: str) -> list[str]:
    paragraphs: list[str] = []
    for section in sections:
        if section.title:
            keep = ppr.replace("<w:pPr>", "<w:pPr><w:keepNext/>", 1) if ppr else "<w:pPr><w:keepNext/></w:pPr>"
            paragraphs.append(f"{opening}{keep}{_run(section.title, _bold(rpr))}</w:p>")
        if section.body:
            for line in section.body.split("\n"):
                if section.style == "list":
                    if line.strip():
                        paragraphs.append(f"{opening}{ppr}{_run('• ' + line.strip(), rpr)}</w:p>")
                elif line:
                    paragraphs.append(f"{opening}{ppr}{_run(line, rpr)}</w:p>")
                else:
                    paragraphs.append(f"{opening}{ppr}</w:p>")
        for table in section.tables:
            paragraphs.append(_table(table, rpr))
            paragraphs.append(f"{opening}{ppr}</w:p>")
    return paragraphs


# Largeur utile d'une page A4 avec des marges de 2,5 cm, en vingtièmes de point.
_TABLE_WIDTH = 9000


def _cell(text: str, rpr: str, width: int, *, header: bool, numeric: bool) -> str:
    shading = '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>' if header else ""
    align = '<w:jc w:val="right"/>' if numeric and not header else ""
    return (
        f'<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/>{shading}</w:tcPr>'
        f'<w:p><w:pPr><w:spacing w:before="40" w:after="40"/>{align}</w:pPr>'
        f"{_run(text, _bold(rpr) if header else rpr)}</w:p></w:tc>"
    )


def _table(table: dict, rpr: str) -> str:
    """Un tableau Word bordé, ligne d'en-tête grisée et répétée sur chaque page."""
    columns = table["columns"]
    numeric = table.get("numeric") or [False] * len(columns)
    width = _TABLE_WIDTH // max(len(columns), 1)
    border = 'w:val="single" w:sz="4" w:space="0" w:color="auto"'
    borders = "".join(f"<w:{side} {border}/>" for side in ("top", "left", "bottom", "right", "insideH", "insideV"))
    xml = [
        '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>'
        f"<w:tblBorders>{borders}</w:tblBorders>"
        '<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>'
        "</w:tblPr><w:tblGrid>",
        "".join(f'<w:gridCol w:w="{width}"/>' for _ in columns),
        "</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>",
        "".join(_cell(label, rpr, width, header=True, numeric=False) for label in columns),
        "</w:tr>",
    ]
    for row in table["rows"]:
        xml.append("<w:tr>")
        xml.extend(
            _cell(value, rpr, width, header=False, numeric=numeric[index] if index < len(numeric) else False)
            for index, value in enumerate(row)
        )
        xml.append("</w:tr>")
    xml.append("</w:tbl>")
    return "".join(xml)


def _signature_block(content: SignaturePart, opening: str, ppr: str, rpr: str) -> list[str]:
    lines = [
        f"Signé par {content.signer}, {content.role}, le {content.date}.",
        f"Référence : {content.reference} · Code de vérification : {content.code}",
        f"Vérification : {settings.frontend_url}/verification?code={content.code}",
    ]
    paragraphs = [f"{opening}{ppr}</w:p>"]
    paragraphs.extend(f"{opening}{ppr}{_run(line, rpr)}</w:p>" for line in lines)
    paragraphs.append(f"{opening}{ppr}{_image_run(content.image)}</w:p>")
    return paragraphs


def _image_run(image: bytes) -> str:
    width, height = png_size(image) or (2, 1)
    cx, cy = _IMAGE_WIDTH, round(_IMAGE_WIDTH * height / width)
    a = "http://schemas.openxmlformats.org/drawingml/2006/main"
    return (
        "<w:r><w:drawing>"
        '<wp:inline distT="0" distB="0" distL="0" distR="0" '
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">'
        f'<wp:extent cx="{cx}" cy="{cy}"/>'
        '<wp:docPr id="90001" name="Signature" descr="Signature dessinée"/>'
        f'<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="{a}" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
        f'<a:graphic xmlns:a="{a}">'
        '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        '<pic:nvPicPr><pic:cNvPr id="0" name="signature.png"/><pic:cNvPicPr/></pic:nvPicPr>'
        f'<pic:blipFill><a:blip r:embed="{_IMAGE_ID}" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>'
        "<a:stretch><a:fillRect/></a:stretch></pic:blipFill>"
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'
        "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>"
    )


# ── Parties du paquet Word ──


def _add_image_relation(rels: str) -> str:
    rels = re.sub(r'<Relationship [^>]*Id="' + _IMAGE_ID + r'"[^>]*/>', "", rels)
    relation = f'<Relationship Id="{_IMAGE_ID}" Type="{_REL_IMAGE}" Target="{_IMAGE_PATH}"/>'
    if "</Relationships>" in rels:
        return rels.replace("</Relationships>", relation + "</Relationships>", 1)
    return f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="{_RELS_NS}">{relation}</Relationships>'


def _add_png_type(types: str) -> str:
    if re.search(r'<Default\s[^>]*Extension="png"', types, re.I):
        return types
    default = '<Default Extension="png" ContentType="image/png"/>'
    if "</Types>" in types:
        return types.replace("</Types>", default + "</Types>", 1)
    if re.search(r"<Types[^>]*/>", types):
        return re.sub(r"<Types([^>]*)/>", lambda m: f"<Types{m.group(1)}>{default}</Types>", types, count=1)
    return f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="{_TYPES_NS}">{default}</Types>'
