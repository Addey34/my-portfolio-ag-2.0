"""Affine la poche de CONTACT-002 sans reconstruire son assemblage."""

import bpy
from mathutils import Matrix


root = bpy.data.objects["LETTER / letter pivot"]
revision = "AG Direction artistique V1"
if root.get("fabrication") == revision:
    raise SystemExit("Cette finition est déjà appliquée à la source.")

parts = list(root.children_recursive)
original = {obj: obj.matrix_world.copy() for obj in parts}
seal = bpy.data.objects["LETTER / seal pivot"]
wax_parts = set(seal.children_recursive)
profile = Matrix.Diagonal((1, 0.49, 1, 1))
wax_depth = Matrix.Diagonal((1, 0.72, 1, 1))
wax_depth.translation.y = (0.49 - 0.72) * original[seal].translation.y

# La compression concerne le profil fermé. Chaque charnière garde ensuite
# des axes unitaires et tourne librement, sans déformation de ses pièces.
for obj in parts:
    deform = wax_depth if obj in wax_parts else profile
    position = original[obj].copy()
    position.translation = deform @ original[obj].translation
    obj.matrix_world = position
    bpy.context.view_layer.update()
    if obj.type == "MESH":
        obj.data.transform(obj.matrix_world.inverted() @ deform @ original[obj])
        obj.data.update()

# Le pli se situe au bord intérieur de la feuille arrière. Le retour du
# papier se dégage ainsi du feuillet lorsqu'il bascule derrière la poche.
hinge = bpy.data.objects["LETTER / flap hinge"]
closed = {obj: obj.matrix_world.copy() for obj in hinge.children}
hinge.location.y = 0.00882
bpy.context.view_layer.update()
for obj, position in closed.items():
    obj.matrix_world = position

def finish(name, rgb, roughness):
    material = bpy.data.materials["LETTER / " + name]
    shader = next(node for node in material.node_tree.nodes
                  if node.type == "BSDF_PRINCIPLED")
    # Valeurs linéaires, dans le référentiel colorimétrique de Blender et glTF.
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Metallic"].default_value = 0
    shader.inputs["Roughness"].default_value = roughness
    return material


finish("blue black paper", (0.029, 0.048, 0.077), 0.84)
finish("slate paper", (0.036, 0.054, 0.083), 0.83)
crease = finish("creased paper", (0.043, 0.063, 0.094), 0.87)
finish("uncoated ivory paper", (0.61, 0.59, 0.53), 0.88)
finish("letterpress brass", (0.22, 0.135, 0.060), 0.81)
finish("oxblood sealing wax", (0.142, 0.071, 0.036), 0.54)
finish("aged brass stamp", (0.29, 0.161, 0.069), 0.61)

# Deux marques de plis convergent sous le rabat. Elles restent sur la
# feuille avant lorsque le rabat s'ouvre et partagent une seule primitive.
vertices = []
faces = []
for side in (-1, 1):
    start = len(vertices)
    y = -0.01335
    vertices.extend([
        (side * 0.920, y, -0.508), (side * 0.910, y, -0.519),
        (side * 0.237, y, 0.082), (side * 0.245, y, 0.089),
    ])
    face = tuple(range(start, start + 4))
    faces.append(face if side == -1 else tuple(reversed(face)))
mesh = bpy.data.meshes.new("LETTER / folded seams")
mesh.from_pydata(vertices, [], faces)
mesh.materials.append(crease)
mesh.update()
seams = bpy.data.objects.new(mesh.name, mesh)
bpy.data.collections["WEB_EXPORT"].objects.link(seams)
seams.parent = root

root["fabrication"] = revision
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
