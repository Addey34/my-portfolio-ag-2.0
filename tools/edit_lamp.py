"""Affine la suspension existante et conserve ses pièces et son pivot."""

import math

import bpy


PROFILE = (
    (0.079, -0.858),
    (0.125, -0.907),
    (0.219, -0.980),
    (0.350, -1.085),
    (0.475, -1.208),
    (0.568, -1.348),
    (0.565, -1.360),
    (0.553, -1.357),
    (0.462, -1.216),
    (0.341, -1.095),
    (0.211, -0.989),
    (0.073, -0.870),
)
SEGMENTS = 64


def reshape_shell():
    mesh = bpy.data.objects["Shade / spun metal shell"].data
    if len(mesh.vertices) != len(PROFILE) * SEGMENTS:
        raise RuntimeError("Profil de l'abat-jour inattendu")
    for row, (radius, height) in enumerate(PROFILE):
        for index in range(SEGMENTS):
            angle = math.tau * index / SEGMENTS
            mesh.vertices[row * SEGMENTS + index].co = (
                radius * math.cos(angle), radius * math.sin(angle), height
            )
    mesh.update()


def proportion(name, radial, axial, height=None):
    part = bpy.data.objects[name]
    part.scale = (radial, radial, axial)
    if height is not None:
        part.location.z = height


def finish(name, color, metallic, roughness):
    mat = bpy.data.materials[name]
    mat.diffuse_color = (*color, mat.diffuse_color[3])
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness


def refine():
    reshape_shell()
    # La génératrice descend de la collerette vers le bord. On oriente la
    # surface visible vers l'extérieur sur les deux pièces tournées.
    for name in ("Shade / spun metal shell", "Bulb / clear glass envelope"):
        mesh = bpy.data.objects[name].data
        if mesh.polygons[0].normal.x < 0:
            mesh.flip_normals()

    proportion("Canopy / ceiling rose", 0.79, 0.75, -0.02625)
    proportion("Canopy / machined edge", 0.79, 0.64, -0.053)
    proportion("Cable / upper strain relief", 0.68, 0.75, -0.110)
    proportion("Cable / braided core", 0.69, 1)
    for index in range(1, 4):
        proportion(f"Cable / woven strand {index}", 0.69, 1)
    proportion("Shade / top ferrule", 0.72, 0.91, -0.782)
    proportion("Shade / brass neck", 0.69, 0.55, -0.857)
    proportion("Shade / rolled brass lip", 0.765, 0.46, -1.354)
    proportion("Shade / fine lower seam", 0.80, 0.66, -1.366)

    proportion("Socket / porcelain insulator", 0.74, 0.90, -1.046)
    proportion("Socket / brass shell", 0.74, 0.95, -1.225)
    for index in range(3):
        proportion(f"Socket / screw thread {index + 1}", 0.74, 0.64,
                   -1.222 - index * 0.046)
    proportion("Bulb / metal base", 0.74, 1.16, -1.408)
    proportion("Bulb / clear glass envelope", 0.83, 0.95, -0.088)
    proportion("Bulb / glass stem", 0.83, 0.95, -1.6745)
    proportion("Bulb / warm luminous core", 0.72, 0.72)

    for name in ("left support", "right support", "glowing coil"):
        part = bpy.data.objects[f"Filament / {name}"]
        proportion(part.name, 0.82, 0.90, -0.176)
        # Le centre de la bobine est sur l'axe optique de la suspension.
        part.location.y = 0.025 * part.scale.y
        if name.endswith("support"):
            pin = part.data.splines[0].points[0]
            pin.co.x = math.copysign(0.016 / part.scale.x, pin.co.x)
            pin.co.y = -0.025

    finish("01 · graphite powder coat", (0.038, 0.049, 0.062), 0.57, 0.42)
    finish("02 · cobalt enamel shade", (0.019, 0.028, 0.048), 0.45, 0.27)
    finish("03 · warm porcelain reflector", (0.43, 0.34, 0.24), 0.16, 0.46)
    finish("04 · brushed brass socket", (0.37, 0.239, 0.105), 0.80, 0.39)
    bpy.data.materials["07 · glowing tungsten"].node_tree.nodes[
        "Principled BSDF"
    ].inputs["Emission Strength"].default_value = 4.0


if __name__ == "__main__":
    refine()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
