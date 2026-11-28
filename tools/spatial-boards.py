"""Planches de captures intégrales, redimensionnées uniformément et légendées."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path('test-results/spatial-006')
output = root / 'handoff'
output.mkdir(exist_ok=True)
font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 17)
title = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 24)

def board(name, heading, rows, width):
    sample = Image.open(rows[0][0][0])
    height = round(sample.height * width / sample.width)
    result = Image.new('RGB', (width * 2 + 48, 104 + len(rows) * (height + 48)), '#10151c')
    draw = ImageDraw.Draw(result)
    draw.text((16, 12), heading, font=title, fill='#f6f3ed')
    draw.text((16, 50), 'Captures réelles intégrales · aucune retouche du rendu', font=font, fill='#bdc8d5')
    for row, pair in enumerate(rows):
        y = 96 + row * (height + 48)
        for column, (path, label) in enumerate(pair):
            x = 16 + column * (width + 16)
            draw.text((x, y), label, font=font, fill='#d8c39a')
            source = Image.open(path).convert('RGB')
            result.paste(source.resize((width, height), Image.Resampling.LANCZOS), (x, y + 32))
    result.save(output / name)

board('desktop-before-after.png', 'AG — Composition du récit / desktop', [
    [(root / phase / f'desktop-{scene}.png', f'{label} · {scene}') for phase, label in [('before', 'Référence 62753e1'), ('final', 'Candidate 006')]]
    for scene in ['galaxy', 'ludora', 'magnotes', 'studies']
], 640)
board('mobile-before-after.png', 'AG — Sculpture et lecture / Android', [
    [(root / phase / f'mobile-{scene}.png', label) for phase, label in [('before', 'Référence 62753e1'), ('final', 'Candidate 006')]]
    for scene in ['galaxy-observatory-active', 'ludora-sync-lab-active', 'magnotes-knowledge-lab-active', 'aigen-execution-lab-idle', 'siteguardian-resilience-lab-incident']
], 360)
board('five-living-sculptures.png', 'AG — Les cinq sculptures / commandes et réponses', [
    [(root / 'final' / f'desktop-{scene}-{state}.png', f'{label} · {caption}') for state, caption in [('idle', 'Repos'), ('active', 'Interaction')]]
    for scene, label in [('galaxy-observatory', 'Galaxy'), ('ludora-sync-lab', 'Ludora'), ('magnotes-knowledge-lab', 'MagNotes'), ('aigen-execution-lab', 'AIGen'), ('siteguardian-resilience-lab', 'SiteGuardian')]
], 640)
print('Trois planches assemblées ; les captures originales restent intactes.')
