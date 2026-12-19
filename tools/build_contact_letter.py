"""Reconstruit la correspondance dans sa source Blender ou dans une scène neuve."""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import blender_kit as kit


OUTPUT = kit.ROOT / "assets" / "blender" / "contact_letter.blend"
letter = bpy.data.objects.get("LETTER / letter pivot")
if letter is None:
    kit.reset_scene()
    letter = kit.pivot("LETTER / letter pivot", (0, 0, 0))
else:
    kit.export = bpy.data.collections["WEB_EXPORT"]
    for obj in list(letter.children_recursive):
        bpy.data.objects.remove(obj, do_unlink=True)


def material(name, color, metallic, roughness):
    name = "LETTER / " + name
    old = bpy.data.materials.get(name)
    if old and not old.users:
        bpy.data.materials.remove(old)
    return kit.material(name, color, metallic, roughness)


cover = material("blue black paper", (0.040, 0.062, 0.090), 0.05, 0.78)
flap_stock = material("slate paper", (0.058, 0.083, 0.116), 0.05, 0.73)
fold = material("creased paper", (0.075, 0.100, 0.126), 0.04, 0.82)
ivory = material("uncoated ivory paper", (0.61, 0.59, 0.53), 0, 0.91)
ink = material("letterpress brass", (0.30, 0.19, 0.087), 0.35, 0.70)
wax = material("oxblood sealing wax", (0.205, 0.064, 0.037), 0.09, 0.48)
stamp = material("aged brass stamp", (0.42, 0.265, 0.110), 0.57, 0.51)

W, H = 1.92, 1.10
X, Z = W / 2, H / 2
CREASE_Y = 0.009


def sheet(name, outline, y, thickness, parent, surface, bevel):
    count = len(outline)
    vertices = [(x, y + depth, z) for depth in (-thickness / 2, thickness / 2)
                for x, z in outline]
    faces = [tuple(range(count)), tuple(reversed(range(count, 2 * count)))]
    for i in range(count):
        j = (i + 1) % count
        faces.append((j, i, i + count, j + count))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return kit.finish(obj, parent, surface, bevel, 2)


def imprint(name, text, size, location, parent, surface):
    font = bpy.data.curves.new(name, "FONT")
    font.body = text
    font.size = size
    font.align_x = "CENTER"
    font.align_y = "CENTER"
    font.resolution_u = 4
    text_object = bpy.data.objects.new(name, font)
    bpy.context.scene.collection.objects.link(text_object)
    evaluated = text_object.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(evaluated)
    bpy.data.objects.remove(text_object, do_unlink=True)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler.x = math.pi / 2
    return kit.finish(obj, parent, surface)


# L'enveloppe forme une poche ouverte. Les plis latéraux et inférieur
# relient les deux feuilles plates sans remplir le passage du courrier.
kit.box("LETTER / body", (W, 0.012, H), (0, 0.024, 0), cover, letter, 0.006)
pocket = [
    (-X, -Z), (X, -Z), (X, Z - 0.02), (0.75, Z - 0.10),
    (0, Z - 0.16), (-0.75, Z - 0.10), (-X, Z - 0.02),
]
sheet("LETTER / pocket", pocket, -0.022, 0.010, letter, cover, 0.003)
for x in (-X + 0.012, X - 0.012):
    kit.box("LETTER / side fold", (0.024, 0.042, H - 0.018),
            (x, 0, -0.004), fold, letter, 0.004)
kit.box("LETTER / bottom fold", (W - 0.035, 0.042, 0.022),
        (0, 0, -Z + 0.012), fold, letter, 0.004)

hinge = kit.pivot("LETTER / flap hinge", (0, CREASE_Y, Z), letter)
flap = [(-X, 0), (-0.93, -0.085), (-0.70, -0.242), (-0.17, -0.499),
        (-0.054, -0.521), (0.054, -0.521), (0.17, -0.499),
        (0.70, -0.242), (0.93, -0.085), (X, 0)]
sheet("LETTER / flap", flap, -0.043, 0.007, hinge, flap_stock, 0.0025)
# Un retour de papier au pli relie le rabat à l'arrière de la poche.
kit.box("LETTER / top crease", (W - 0.025, 0.058, 0.007),
        (0, -0.015, -0.003), fold, hinge, 0.003)

paper = kit.pivot("LETTER / paper pivot", (0, 0.004, -0.047), letter)
kit.box("LETTER / paper", (1.72, 0.008, 0.94), (0, 0, 0), ivory, paper, 0.003)
imprint("LETTER / paper signature", "AG", 0.125, (0, -0.0045, 0.326), paper, ink)
kit.box("LETTER / letterpress rule", (0.29, 0.001, 0.004),
        (0, -0.0045, 0.234), ink, paper)

seal = kit.pivot("LETTER / seal pivot", (0, -0.05, -0.022), letter)
segments = 64
rings = ((0.107, 0.014), (0.135, 0.008), (0.143, -0.002),
         (0.138, -0.013), (0.117, -0.019), (0.094, -0.021))
vertices = []
for radius, y in rings:
    for index in range(segments):
        angle = math.tau * index / segments
        radius_at_angle = radius * (1 + 0.048 * math.sin(5 * angle)
                                    + 0.021 * math.cos(9 * angle))
        vertices.append((radius_at_angle * math.cos(angle), y,
                         radius_at_angle * math.sin(angle)))
faces = [tuple(reversed(range(segments)))]
for row in range(len(rings) - 1):
    for index in range(segments):
        following = (index + 1) % segments
        faces.append((row * segments + index, row * segments + following,
                      (row + 1) * segments + following, (row + 1) * segments + index))
faces.append(tuple(range((len(rings) - 1) * segments, len(vertices))))
mesh = bpy.data.meshes.new("LETTER / pressed wax")
mesh.from_pydata(vertices, [], faces)
mesh.update()
obj = bpy.data.objects.new("LETTER / seal", mesh)
bpy.context.scene.collection.objects.link(obj)
kit.finish(obj, seal, wax)
for polygon in mesh.polygons[1:-1]:
    polygon.use_smooth = True
kit.torus("LETTER / seal ring", 0.095, 0.0024, (0, -0.021, 0),
          (math.pi / 2, 0, 0), stamp, seal, 48, 8)
imprint("LETTER / seal core", "AG", 0.125, (0, -0.023, 0), seal, stamp)

if bpy.data.filepath:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
else:
    kit.studio_setup(OUTPUT, camera_location=(-2.6, -6, 1.6), scale=3.2)
