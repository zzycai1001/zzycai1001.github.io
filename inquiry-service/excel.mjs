// Standalone client-side XLSX writer. All customer values are inline text,
// including numbers, email addresses and strings beginning with "=" or "+".
const statuses = { new: '待跟进', contacted: '已跟进', closed: '已关闭', spam: '垃圾询盘' };
const notices = { pending: '待发送', sending: '发送中', accepted: '服务商已接收', failed: '发送失败' };

function beijingTime(value) {
  if (!value) return '';
  const iso = String(value).replace(' ', 'T');
  const ms = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(iso) ? iso : iso + 'Z');
  if (!Number.isFinite(ms)) return value;
  return new Date(ms + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
}

const columns = [
  ['询盘编号', 41, r => r.reference],
  ['收到时间（北京时间）', 25, r => beijingTime(r.received_at)],
  ['跟进状态', 14, r => statuses[r.status] || r.status],
  ['名', 17, r => r.first_name],
  ['姓', 17, r => r.last_name],
  ['公司', 32, r => r.company],
  ['国家或地区', 19, r => r.country],
  ['邮箱', 33, r => r.email],
  ['电话', 23, r => r.phone],
  ['询盘内容', 62, r => r.message],
  ['来源页面', 42, r => r.page],
  ['邮件通知', 19, r => notices[r.notification] || r.notification],
  ['尝试次数', 13, r => r.attempts],
  ['最近错误', 24, r => r.last_error],
  ['邮件受理时间（北京时间）', 30, r => beijingTime(r.accepted_at)]
];

function text(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '\uFFFD')
    .replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\r/g, '&#13;');
}

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const letter = i => String.fromCharCode(65 + i);

function worksheet(rows) {
  const range = 'A1:' + letter(columns.length - 1) + (rows.length + 1);
  const widths = columns.map(([, width], i) =>
    `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('');
  function row(data, n) {
    const cells = columns.map(([label, , get], i) =>
      `<c r="${letter(i)}${n}" s="${n === 1 ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${text(n === 1 ? label : get(data))}</t></is></c>`);
    return `<row r="${n}"${n === 1 ? ' ht="25" customHeight="1"' : ''}>${cells.join('')}</row>`;
  }
  return `<worksheet xmlns="${sheetNS}">
    <dimension ref="${range}"/>
    <sheetViews><sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView></sheetViews>
    <cols>${widths}</cols>
    <sheetData>${row(null, 1)}${rows.map((r,i) => row(r, i+2)).join('')}</sheetData>
    <autoFilter ref="${range}"/>
  </worksheet>`;
}

const styles = `<styleSheet xmlns="${sheetNS}">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF164367"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function relationships(parts) {
  return `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${parts.map(([type, path], i) =>
    `<Relationship Id="rId${i+1}" Type="${relNS}/${type}" Target="${path}"/>`).join('')}</Relationships>`;
}

export function makeWorkbook(rows) {
  if (rows.length > 1048575) throw new RangeError('请缩小筛选范围后再导出');
  return zip({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}styles+xml"/>
    </Types>`,
    '_rels/.rels': relationships([['officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook xmlns="${sheetNS}" xmlns:r="${relNS}">
      <sheets><sheet name="客户询盘" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationships([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': worksheet(rows)
  });
}

// Minimal ZIP "store" format. Only the fixed ASCII part names above become paths.
const crcTable = Uint32Array.from({length:256}, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

function zip(parts) {
  const encoder = new TextEncoder();
  const files = Object.entries(parts).map(([name, data]) => {
    const bytes = encoder.encode(xml + data);
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    return {name:encoder.encode(name), bytes, crc:~crc};
  });
  const size = files.reduce((n, f) => n + 30 + 46 + f.name.length * 2 + f.bytes.length, 22);
  if (size > 0xffffffff) throw new RangeError('请缩小筛选范围后再导出');
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let pos = 0;
  function u16(n) { view.setUint16(pos, n, true); pos += 2; }
  function u32(n) { view.setUint32(pos, n, true); pos += 4; }
  function write(bytes) { out.set(bytes, pos); pos += bytes.length; }
  function header(f) {
    u16(20); u16(0); u16(0); u16(0); u16(33); // version, flags, store, 1980-01-01
    u32(f.crc); u32(f.bytes.length); u32(f.bytes.length);
    u16(f.name.length); u16(0);
  }
  for (const f of files) {
    f.offset = pos;
    u32(0x04034b50); header(f); write(f.name); write(f.bytes);
  }
  const start = pos;
  for (const f of files) {
    u32(0x02014b50); u16(20); header(f);
    u16(0); u16(0); u16(0); u32(0); u32(f.offset); write(f.name);
  }
  const length = pos - start;
  u32(0x06054b50); u16(0); u16(0); u16(files.length); u16(files.length);
  u32(length); u32(start); u16(0);
  return out;
}
