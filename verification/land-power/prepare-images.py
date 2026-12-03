"""Create photographic size variants; never re-encode the supplied logo."""
from pathlib import Path
from PIL import Image
import hashlib
import json

root = Path(__file__).resolve().parents[2]
package = root.parent / 'Land_Power_Homepage_reference/land-power-homepage-reference'
output = root / 'public/assets/land-power'
sources = {
    'plots': package / 'assets/land-power-open-plots-hero.png',
    'villa': package / 'assets/land-power-villa-reference.png',
    'upcoming': Path(__file__).parent / 'upcoming.png',
    'completed': Path(__file__).parent / 'completed.png',
}
manifest = []
for name, path in sources.items():
    original = Image.open(path).convert('RGB')
    for width in [480, 800, 1400]:
        image = original.resize((width, round(original.height * width / original.width)), Image.Resampling.LANCZOS)
        target = output / f'{name}-{width}.webp'
        image.save(target, quality=84, method=6)
        manifest.append({'file': target.name, 'size': image.size, 'bytes': target.stat().st_size})
for name, size in [('director', (600, 400)), ('customer', (180, 169))]:
    source = Path(__file__).parent / (name + ('.jpg' if name == 'customer' else '.png'))
    image = Image.open(source).convert('RGB')
    image.thumbnail(size, Image.Resampling.LANCZOS)
    target = output / (name + '.webp')
    image.save(target, quality=88, method=6)
    manifest.append({'file': target.name, 'size': image.size, 'bytes': target.stat().st_size})
logo = output / 'logo-original.webp'
assert logo.read_bytes() == (package / 'assets/land-power-logo-original.webp').read_bytes()
manifest.append({'file': logo.name, 'bytes': logo.stat().st_size, 'sha256': hashlib.sha256(logo.read_bytes()).hexdigest(), 'alpha_bounds': Image.open(logo).getbbox()})
(Path(__file__).parent / 'image-check.json').write_text(json.dumps(manifest, indent=2))
print(f'Prepared {len(manifest) - 1} optimized photographs; original logo unchanged.')
