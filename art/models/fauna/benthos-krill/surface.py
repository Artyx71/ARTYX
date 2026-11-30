from math import cos, sin, tau

import bpy
from mathutils import Vector


def tint(hex_color):
    channels = bytes.fromhex(hex_color)
    linear = []
    for channel in channels:
        value = channel / 255
        linear.append(value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4)
    return (*linear, 1.0)


class Surface:
    def __init__(self):
        self.points = []
        self.faces = []
        self.colors = []
        self.uvs = []
        self.polyps = []

    def polyp(self, start, origin):
        self.polyps.append((start, len(self.points), tuple(origin)))

    def vertex(self, point, tone, uv):
        x, y, z = point
        self.points.append((x, -z, y))
        self.colors.append(tint(tone))
        self.uvs.append(uv)
        return len(self.points) - 1

    def tube(self, sections, sides, *, closed=True, axis=None, contour=None):
        centers = [Vector(section[0]) for section in sections]
        direction = Vector(axis).normalized() if axis else (centers[-1] - centers[0]).normalized()
        reference = Vector((0, 0, 1)) if abs(direction.z) < 0.8 else Vector((0, 1, 0))
        start = len(self.points)
        for row, (center, (_, radius_u, radius_v, tone)) in enumerate(zip(centers, sections, strict=True)):
            previous = centers[max(0, row - 1)]
            following = centers[min(row + 1, len(centers) - 1)]
            local_axis = direction if axis else (following - previous).normalized()
            u = local_axis.cross(reference).normalized()
            v = local_axis.cross(u)
            for side in range(sides):
                angle = tau * side / sides
                scale, rise = contour(angle, row) if contour else (1, 0)
                radial = u * (radius_u * cos(angle)) + v * (radius_v * sin(angle))
                point = center + radial * scale + local_axis * rise
                self.vertex(point, tone, (side / sides, row / (len(centers) - 1)))
            if row:
                previous_row = start + (row - 1) * sides
                for side in range(sides):
                    successor = (side + 1) % sides
                    self.faces.append(
                        (previous_row + side, previous_row + successor,
                         previous_row + successor + sides, previous_row + side + sides)
                    )
        if closed:
            self.faces.append(tuple(reversed(range(start, start + sides))))
            self.faces.append(tuple(range(len(self.points) - sides, len(self.points))))

    def panel(self, points, tone):
        corners = tuple(self.vertex(point, tone, (i % 2, i // 2)) for i, point in enumerate(points))
        self.faces.append(corners)

    def object(self, name, roughness):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.validate()
        mesh.update()
        colors = mesh.color_attributes.new(name="Albedo", type="FLOAT_COLOR", domain="POINT")
        for vertex, color in zip(colors.data, self.colors, strict=True):
            vertex.color = color
        uv_layer = mesh.uv_layers.new(name="Surface UV")
        for loop in mesh.loops:
            uv_layer.data[loop.index].uv = self.uvs[loop.vertex_index]
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) <= 4

        if self.polyps:
            pivots = mesh.attributes.new("_polyp", "FLOAT_VECTOR", "POINT")
            for start, end, origin in self.polyps:
                for index in range(start, end):
                    pivots.data[index].vector = origin

        material = bpy.data.materials.new(name)
        material.use_nodes = True
        nodes = material.node_tree.nodes
        color_node = nodes.new("ShaderNodeVertexColor")
        color_node.layer_name = "Albedo"
        bsdf = nodes.get("Principled BSDF")
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["IOR"].default_value = 1.37
        material.node_tree.links.new(color_node.outputs["Color"], bsdf.inputs["Base Color"])
        mesh.materials.append(material)

        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def section(point, width, height, tone):
    return (point, width, height, tone)
