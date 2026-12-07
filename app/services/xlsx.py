"""Write formatted Excel reports using SpreadsheetML and the standard library."""
import io
import zipfile
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime
from functools import lru_cache
from math import isfinite
from textwrap import wrap
from xml.sax.saxutils import escape, quoteattr

HEADER_ROW = 5
EXCEL_EPOCH = date(1899, 12, 30)
XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
MAX_COLUMN_WIDTH = 50
INVALID_XML = dict.fromkeys([*(i for i in range(32) if i not in (9, 10, 13)), *range(0xD800, 0xE000), 0xFFFE, 0xFFFF])

# Format code, alignment, and minimum width in Excel character units.
FORMATS = {
    'text': ('', 'left', 12),
    'center': ('', 'center', 11),
    'id': ('0', 'center', 10),
    'count': ('#,##0', 'right', 13),
    'money': ('#,##0" ₫"', 'right', 18),
    'rate': ('0.00%', 'right', 13),
    'score': ('0.000%', 'right', 13),
    'weight': ('#,##0.00', 'right', 13),
    'ms': ('#,##0.0000', 'right', 14),
    'date': ('dd/mm/yyyy', 'center', 17),
    'datetime': ('dd/mm/yyyy hh:mm', 'center', 24),
    'timestamp': ('dd/mm/yyyy hh:mm:ss', 'center', 27),
}


@dataclass
class Sheet:
    name: str
    header: Sequence[str]
    rows: Iterable[Sequence]
    formats: tuple[str, ...] = ()
    subtitle: str = ''
    row_formats: dict[int, tuple[str, ...]] = field(default_factory=dict)
    highlight_rows: tuple[int, ...] = ()
    filter_rows: bool = True


def _column(index):
    name = ''
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        name = chr(65 + rest) + name
    return name

def _clean(text):
    # XML 1.0 forbids most control characters; Excel refuses the file if they slip through.
    return str(text).translate(INVALID_XML)

def _text(value):
    return escape(_clean(value))


def _cell(ref, value, style=0, text=_text):
    style_attr = f' s="{style}"' if style else ''
    if isinstance(value, bool):
        value = 'có' if value else 'không'
    if isinstance(value, date):
        day = value.date() if isinstance(value, datetime) else value
        serial = (day - EXCEL_EPOCH).days
        # Excel includes the fictitious 29/02/1900 in its 1900 date system.
        if serial < 61:
            serial -= 1
        if isinstance(value, datetime):
            serial += (value.hour * 3600 + value.minute * 60 + value.second) / 86400
        value = serial
    if isinstance(value, int) or isinstance(value, float) and isfinite(value):
        return f'<c r="{ref}"{style_attr}><v>{value}</v></c>'
    if value is None or value == '':
        return f'<c r="{ref}"{style_attr}/>'
    return f'<c r="{ref}" t="inlineStr"{style_attr}><is><t xml:space="preserve">{text(str(value))}</t></is></c>'

def _xf(font=0, fill=0, border=0, number=0, alignment='left', wrapped=False):
    wrap_attr = ' wrapText="1"' if wrapped else ''
    indent = ' indent="1"' if alignment != 'center' else ''
    return (f'<xf numFmtId="{number}" fontId="{font}" fillId="{fill}" borderId="{border}" xfId="0"'
            ' applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1">'
            f'<alignment horizontal="{alignment}" vertical="center"{indent}{wrap_attr}/></xf>')


def _styles():
    fonts = tuple(f'<font>{emphasis}<sz val="13"/><color rgb="{color}"/><name val="Times New Roman"/><family val="1"/></font>'
                  for emphasis, color in (('', 'FF262423'), ('<b/>', 'FFFFFFFF'), ('<b/>', 'FF262423'),
                                          ('<i/>', 'FF625C57')))
    fills = ('<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
             *(f'<fill><patternFill patternType="solid"><fgColor rgb="FF{color}"/><bgColor indexed="64"/></patternFill></fill>'
               for color in ('292725', 'F7F6F4', 'F0E7DF')))
    table_edges = ''.join(f'<{edge} style="thin"><color rgb="FFC8C3BD"/></{edge}>'
                          for edge in ('left', 'right', 'top', 'bottom'))
    borders = ('<border><left/><right/><top/><bottom/><diagonal/></border>',
               '<border><left/><right/><top/><bottom style="thin"><color rgb="FFB48B72"/></bottom><diagonal/></border>',
               f'<border>{table_edges}<diagonal/></border>')
    # The first four styles are Normal, column header, sheet title, and subtitle.
    cells = [_xf(), _xf(font=1, fill=2, border=2, alignment='center', wrapped=True),
             _xf(font=2, border=1), _xf(font=3)]
    formats, indexes = [], {}
    for name, (code, alignment, _) in FORMATS.items():
        number = 0
        if code:
            number = 164 + len(formats)
            formats.append(f'<numFmt numFmtId="{number}" formatCode={quoteattr(code)}/>')
        for band, fill in enumerate((0, 3, 4)):
            indexes[name, band] = len(cells)
            cells.append(_xf(font=2 if band == 2 else 0, fill=fill, border=2, number=number,
                             alignment=alignment, wrapped=name in ('text', 'center')))
    parts = (('numFmts', formats), ('fonts', fonts), ('fills', fills), ('borders', borders),
             ('cellStyleXfs', ('<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>',)),
             ('cellXfs', cells), ('cellStyles', ('<cellStyle name="Normal" xfId="0" builtinId="0"/>',)))
    styles = ''.join(f'<{tag} count="{len(items)}">{"".join(items)}</{tag}>' for tag, items in parts)
    return f'{XML_HEADER}<styleSheet xmlns="{MAIN_NS}">{styles}</styleSheet>', indexes


STYLES, STYLE_INDEX = _styles()


def _width(value, format_name):
    minimum = FORMATS[format_name][2]
    if value is None or isinstance(value, date):
        return minimum
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        length = len(str(value))
        # Reserve space for thousands separators, currency, and decimal places.
        return max(minimum, length + length // 3 + 7)
    return max(minimum, max((len(line) for line in str(value).splitlines()), default=0) + 5)


def _sheet(sheet):
    rows = list(sheet.rows)
    escaped_text = lru_cache(maxsize=1024)(_text)
    columns = [_column(i) for i in range(len(sheet.header))]
    last_column = columns[-1]
    defaults = sheet.formats or ('text',) * len(columns)
    widths = [max(FORMATS[fmt][2], len(label) + 6) for label, fmt in zip(sheet.header, defaults)]
    for index, row in enumerate(rows):
        formats = sheet.row_formats.get(index, defaults)
        for i, (value, format_name) in enumerate(zip(row, formats)):
            if widths[i] < MAX_COLUMN_WIDTH:
                widths[i] = min(MAX_COLUMN_WIDTH, max(widths[i], _width(value, format_name)))
    title_width = max(round(len(sheet.name) * 1.55), len(sheet.subtitle)) + 6
    widths[-1] = min(MAX_COLUMN_WIDTH, widths[-1] + max(0, title_width - sum(widths)))
    cols = ''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(widths, 1))
    views = '<sheetViews><sheetView showGridLines="0" workbookViewId="0">'
    if sheet.filter_rows:
        first_data = HEADER_ROW + 1
        views += (f'<pane ySplit="{HEADER_ROW}" topLeftCell="A{first_data}" activePane="bottomLeft" state="frozen"/>'
                  f'<selection pane="bottomLeft" activeCell="A{first_data}" sqref="A{first_data}"/>')
    views += '</sheetView></sheetViews>'
    lines = [
        f'<row r="2" ht="30" customHeight="1">{_cell("A2", sheet.name, 2)}'
        + ''.join(_cell(f'{col}2', None, 2) for col in columns[1:]) + '</row>',
        f'<row r="3" ht="24" customHeight="1">{_cell("A3", sheet.subtitle, 3)}</row>',
        f'<row r="{HEADER_ROW}" ht="28" customHeight="1">'
        + ''.join(_cell(f'{col}{HEADER_ROW}', label, 1) for col, label in zip(columns, sheet.header)) + '</row>',
    ]
    for index, row in enumerate(rows):
        formats = sheet.row_formats.get(index, defaults)
        n = HEADER_ROW + 1 + index
        band = 2 if index in sheet.highlight_rows else index % 2
        cells = []
        height = 22
        for col, value, width, format_name in zip(columns, row, widths, formats):
            cells.append(_cell(f'{col}{n}', value, STYLE_INDEX[format_name, band], escaped_text))
            if isinstance(value, str) and ('\n' in value or len(value) > width - 5):
                line_count = sum(max(1, len(wrap(line, width - 5))) for line in value.split('\n'))
                height = max(height, min(409, 4 + 18 * line_count))
        lines.append(f'<row r="{n}" ht="{height}" customHeight="1">{"".join(cells)}</row>')
    last_row = HEADER_ROW + len(rows)
    filters = f'<autoFilter ref="A{HEADER_ROW}:{last_column}{last_row}"/>' if sheet.filter_rows and rows else ''
    merges = (f'<mergeCells count="2"><mergeCell ref="A2:{last_column}2"/><mergeCell ref="A3:{last_column}3"/></mergeCells>'
              if len(columns) > 1 else '')
    return (f'{XML_HEADER}<worksheet xmlns="{MAIN_NS}"><sheetPr><tabColor rgb="FFB48B72"/>'
            '<pageSetUpPr fitToPage="1"/></sheetPr>'
            f'<dimension ref="A2:{last_column}{last_row}"/>{views}<sheetFormatPr defaultRowHeight="18"/>'
            f'<cols>{cols}</cols><sheetData>{"".join(lines)}</sheetData>{filters}{merges}'
            '<pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.15" footer="0.15"/>'
            '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>')

def workbook(sheets):
    """Return XLSX bytes for sheets described by Sheet or (name, header, rows)."""
    sheets = [sheet if isinstance(sheet, Sheet) else Sheet(*sheet) for sheet in sheets]
    names = [''.join(ch for ch in _clean(sheet.name) if ch not in '[]:*?/\\')[:31].strip("'") or 'Sheet'
             for sheet in sheets]
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as archive:
        archive.writestr('[Content_Types].xml',
                         '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                         '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                         '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                         '<Default Extension="xml" ContentType="application/xml"/>'
                         '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                         '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
                         + ''.join(f'<Override PartName="/xl/worksheets/sheet{i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                                   for i in range(len(sheets))) + '</Types>')
        archive.writestr('_rels/.rels',
                         '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                         '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                         '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
                         '</Relationships>')
        archive.writestr('xl/workbook.xml',
                         '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                         '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                         '<bookViews><workbookView activeTab="0"/></bookViews><sheets>'
                         + ''.join(f'<sheet name={quoteattr(n)} sheetId="{i + 1}" r:id="rId{i + 1}"/>'
                                   for i, n in enumerate(names)) + '</sheets></workbook>')
        archive.writestr('xl/_rels/workbook.xml.rels',
                         '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                         '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                         + ''.join(f'<Relationship Id="rId{i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i + 1}.xml"/>'
                                   for i in range(len(sheets)))
                         + f'<Relationship Id="rId{len(sheets) + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
                         '</Relationships>')
        archive.writestr('xl/styles.xml', STYLES)
        for i, sheet in enumerate(sheets, 1):
            archive.writestr(f'xl/worksheets/sheet{i}.xml', _sheet(sheet))
    return buffer.getvalue()
