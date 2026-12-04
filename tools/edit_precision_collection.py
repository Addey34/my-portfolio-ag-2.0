"""Applique les finitions de MASTERY-002 à une source existante."""

import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


FINISHES = {
    "stack_cube": {
        "CUBE / brushed titanium": ((0.35, 0.41, 0.48), 0.94, 0.46),
        "CUBE / polished edge": ((0.51, 0.58, 0.65), 0.92, 0.32),
        "CUBE / aged brass": ((0.48, 0.32, 0.16), 0.89, 0.41),
    },
    "solutions_monolith": {
        "MONO / seam light": ((0.12, 0.16, 0.20), 0.82, 0.47, 0.06),
        "MONO / polished edge": ((0.40, 0.48, 0.53), 0.87, 0.42),
        "MONO / aged brass": ((0.48, 0.33, 0.17), 0.9, 0.42),
    },
    "selection_seals": {
        "SEAL / aged brass": ((0.48, 0.34, 0.17), 0.89, 0.42),
        "SEAL / polished edge": ((0.52, 0.60, 0.67), 0.91, 0.32),
    },
    "galaxy_astrolabe": {
        "ASTRO / energy ring": ((0.09, 0.23, 0.42), 0.16, 0.34, 0.55),
        "ASTRO / aged brass": ((0.50, 0.34, 0.17), 0.90, 0.39),
    },
    "ludora_dice": {
        "DICE / indigo enamel": ((0.043, 0.077, 0.154), 0.06, 0.43),
        "DICE / cyan index": ((0.09, 0.39, 0.46), 0.08, 0.42, 0.36),
        "DICE / aged brass": ((0.48, 0.31, 0.15), 0.91, 0.41),
        "DICE / polished edge": ((0.58, 0.65, 0.72), 0.91, 0.29),
    },
    "magnotes_grimoire": {
        "BOOK / oxblood leather": ((0.105, 0.029, 0.028), 0, 0.68),
        "BOOK / ivory paper": ((0.76, 0.69, 0.53), 0, 0.86),
        "BOOK / champagne": ((0.55, 0.42, 0.25), 0.86, 0.43),
        "BOOK / oiled strap": ((0.15, 0.073, 0.041), 0, 0.64),
    },
    "studies_artifacts": {
        "ART / aged brass": ((0.48, 0.32, 0.16), 0.9, 0.42),
        "ART / polished edge": ((0.53, 0.63, 0.70), 0.9, 0.35),
        "ART / lens glass": ((0.25, 0.32, 0.58), 0, 0.10),
        "ART / pupil": ((0.82, 0.41, 0.12), 0, 0.37, 1.0),
    },
}


def finish(material, rgb, metallic, roughness, emission=None):
    """Les couleurs restent dans l'espace linéaire de Blender."""
    shader = next(node for node in material.node_tree.nodes
                  if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if emission is not None:
        shader.inputs["Emission Strength"].default_value = emission
    material.diffuse_color = (*rgb, shader.inputs["Alpha"].default_value)


def fit_monolith_couplers():
    # L'ancienne lame flottante devient un pied en retrait, engagé de 0,016
    # unité dans le corps. Le pas d'exposition et les quatre pivots restent.
    for index in range(1, 5):
        joint = bpy.data.objects[f"MONO / {index:02d} seam"]
        world = joint.matrix_world
        center = world @ (sum((Vector(corner) for corner in joint.bound_box), Vector()) / 8)
        section = Matrix.Diagonal((0.64, 0.71, 0.082 / 0.012, 1))
        target = center + Vector((0, 0, 0.02))
        joint.data.transform(
            world.inverted() @ Matrix.Translation(target) @ section
            @ Matrix.Translation(-center) @ world
        )
        joint.data.update()


def seat_enamel_plates():
    graphite = bpy.data.materials["SEAL / graphite recess"]
    colors = {
        "galaxy": (0.057, 0.086, 0.135),
        "ludora": (0.041, 0.102, 0.119),
        "magnotes": (0.108, 0.056, 0.095),
    }
    for stem, color in colors.items():
        plate = bpy.data.objects[f"SEAL / {stem} plate"]
        enamel = graphite.copy()
        enamel.name = f"SEAL / {stem} enamel"
        finish(enamel, color, 0.05, 0.43)
        plate.data.materials[0] = enamel


def distinguish_instruments():
    lens = bpy.data.objects["LENS / frame"]
    lens.data.materials[0] = bpy.data.materials["ART / brushed titanium"]
    # Le tourillon remplace le plot sphérique et relie la coque ±0,55 à la
    # bague ±0,78. Il tourne sous le même pivot de veille.
    for node in bpy.data.objects["EYE / gimbal spin"].children:
        if not node.name.startswith("EYE / gimbal node"):
            continue
        node.location.x = math.copysign(0.666, node.location.x)
        mesh = bmesh.new()
        bmesh.ops.create_cone(
            mesh, cap_ends=True, cap_tris=False, segments=16,
            radius1=0.052, radius2=0.045, depth=0.28,
            matrix=Matrix.Rotation(math.copysign(math.pi / 2, node.location.x), 4, "Y"),
        )
        node.data.clear_geometry()
        mesh.to_mesh(node.data)
        mesh.free()
        for polygon in node.data.polygons:
            polygon.use_smooth = len(polygon.vertices) == 4
        node.data.update()


scene = bpy.context.scene
model = Path(bpy.data.filepath).stem
if model not in FINISHES:
    raise ValueError(f"Source hors périmètre : {model}")
if scene.get("ag_mastery_002"):
    raise ValueError("La finition MASTERY-002 a déjà été appliquée.")

for name, spec in FINISHES[model].items():
    finish(bpy.data.materials[name], *spec)
for mat in {mat for obj in bpy.data.collections["WEB_EXPORT"].all_objects
            if obj.type == "MESH" for mat in obj.data.materials if mat}:
    if "/ rune " in mat.name:
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Emission Strength"].default_value = 0.58

operation = {
    "solutions_monolith": fit_monolith_couplers,
    "selection_seals": seat_enamel_plates,
    "studies_artifacts": distinguish_instruments,
}.get(model)
if operation:
    operation()
scene["ag_mastery_002"] = True
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
