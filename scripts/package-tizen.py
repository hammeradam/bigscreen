"""Package an unsigned Tizen widget. Never sign, install, or contact a TV."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parent.parent
dist = root / 'dist'
required = ['index.html', 'config.xml', 'icon.png', 'tmdb.svg']
for name in required:
    if not (dist / name).is_file():
        raise SystemExit(f'Missing {name}; run npm run build first.')
ET.parse(dist / 'config.xml')
artifacts = root / 'artifacts'
artifacts.mkdir(exist_ok=True)
output = artifacts / 'CineSphere-0.1.0-unsigned.wgt'
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for path in sorted(dist.rglob('*')):
        if path.is_file():
            archive.write(path, path.relative_to(dist))
print(f'Unsigned package: {output}')
print('Sign with your own Samsung certificate before installation. No TV was contacted.')
