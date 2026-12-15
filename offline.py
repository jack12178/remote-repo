"""Build the downloadable standalone edition without external dependencies."""
from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parent
public = root / 'public'

def uri(name):
    mime = 'image/jpeg' if name.endswith('.jpg') else 'image/svg+xml'
    data = b64encode((public / name).read_bytes()).decode()
    return 'data:' + mime + ';base64,' + data

html = (public / 'index.html').read_text()
for css in ['styles', 'studio']:
    html = html.replace(f'<link rel="stylesheet" href="/{css}.css" />',
                        '<style>' + (public / f'{css}.css').read_text() + '</style>')
for js in ['icons', 'studio', 'app']:
    source = (public / f'{js}.js').read_text()
    if js == 'app':
        for page in ['mobile', 'about']:
            source = source.replace(f'location.pathname.startsWith("/{page}")',
                                    f'location.search === "?{page}"')
        source = source.replace('src="/${id}.svg"', 'src="${art[id]}"')
        source = 'const art = {dewu:"'+uri('dewu.svg')+'",ctrip:"'+uri('ctrip.svg')+'"};\n' + source
    for page in ['mobile','about','']:
        source = source.replace(f'"/{page}"', f'"?{page}"')
    for img in (public / 'photos').glob('*.jpg'):
        source = source.replace('/photos/'+img.name, uri('photos/'+img.name))
    html = html.replace(f'<script src="/{js}.js"></script>', '<script>'+source+'</script>')
html = html.replace('/zf.svg',uri('zf.svg'))
html += '\n<!--\n'+(public / 'lucide-license.txt').read_text().replace('--','—')+'\n-->\n'
(root / 'zf.html').write_text(html)
