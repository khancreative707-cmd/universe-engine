"""Regenerates assets/fonts from locally installed Inter and Montserrat (both SIL Open Font License 1.1)."""
import pathlib
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'assets' / 'fonts'
chars = set(range(0x20, 0x7F)) | set(range(0xA0, 0x180)) | set(range(0x391, 0x3CA)) | set(range(0x2010, 0x2060))
for p in (root / 'src').rglob('*.ts*'):
    chars |= {ord(c) for c in p.read_text(encoding='utf-8') if ord(c) > 0x7F}

def save(font, name):
    opts = subset.Options(); opts.flavor = 'woff'; opts.layout_features = ['kern', 'liga', 'tnum', 'case', 'subs', 'sups', 'frac']
    s = subset.Subsetter(opts); s.populate(unicodes=chars); s.subset(font)
    font.flavor = 'woff'; font.save(out / name); print(name, (out / name).stat().st_size)

for weight, file in ((400, 'Regular'), (500, 'Medium'), (600, 'SemiBold')):
    save(TTFont(f'/usr/share/fonts/opentype/inter/Inter-{file}.otf'), f'inter-{weight}.woff')
var = TTFont('/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf')
for weight in (500, 700):
    save(instancer.instantiateVariableFont(TTFont(var.reader.file.name), {'wght': weight}), f'montserrat-{weight}.woff')
covered = set(TTFont(out / 'inter-400.woff').getBestCmap())
missing = sorted(c for c in chars if c > 0x7F and c not in covered and not (0x180 > c >= 0xA0) and not (0x391 <= c < 0x3CA) and not (0x2010 <= c < 0x2060))
print('characters used in source but absent from Inter:', ' '.join(f'{chr(c)} U+{c:04X}' for c in missing) or 'none')
