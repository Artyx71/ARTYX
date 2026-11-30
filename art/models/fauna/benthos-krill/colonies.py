from math import cos, pi, sin, tau
from random import Random

from mathutils import Vector

from surface import Surface, section


def holdfast(mesh, radius, height, sides=32):
    # Единая низкая опора пересекает основания всех ветвей и сохраняет якорь y=0.
    rings = [(0, 0.80), (0.025, 1.0), (height * .43, .97),
             (height * .81, .68), (height, .25)]
    if sides < 10:
        rings = [rings[i] for i in (0, 2, 4)]
    mesh.tube([section((0, y, 0), radius * r, radius * r * .83, "858577")
               for y, r in rings], sides, axis=(0, 1, 0),
              contour=lambda a, row: (1 + .12 * sin(5 * a + .4) + .06 * cos(3 * a), 0))


def gradient(a, b, t):
    t = min(1, max(0, t))
    return ''.join(f'{round(int(a[i:i+2], 16) * (1-t) + int(b[i:i+2], 16) * t):02x}'
                   for i in (0, 2, 4))


def reef_coral(detailed, seed=31, *, enhanced=False):
    mesh = Surface()
    rng = Random(seed)
    cup_rng = Random(seed + 1100)

    def calyx(origin, direction, size, extended, basal=False):
        radii = (0.022, 0.034, 0.050, 0.064, 0.066, 0.054, 0.039, 0.002)
        heights = (0.00, 0.034, 0.075, 0.109, 0.133, 0.134, 0.111, 0.090)
        colors = ("808173", "8d8a78", "a59982", "bab29a", "cdc5ac", "bbb096", "9d8f77", "666154")
        if enhanced:
            # Узкие переходы снаружи, выпуклый венчик и складчатая спускающаяся внутрь стенка.
            radii = (.022, .028, .037, .048, .058, .065, .066, .059, .049, .034, .002)
            heights = (.0, .018, .040, .065, .089, .112, .133, .137, .129, .108, .090)
            colors = ("808173", "858475", "928d7b", "a39783", "ada18b", "bdb39c",
                      "d4c8ad", "c8bb9e", "b1a58a", "8d826d", "615a4d")
        phase = cup_rng.uniform(0, tau)
        rows = [section(origin + direction * height * size, radius * size, radius * size, color)
                for height, radius, color in zip(heights, radii, colors, strict=True)]
        if not detailed:
            rows = [rows[i] for i in ((0, 4, 7) if basal else (0, 4))]

        def crown(angle, row):
            if enhanced:
                ribs = sin(6 * angle + phase)
                septa = .12 * ribs if row in (5, 6, 7, 8, 9) else .035 * ribs
                return (1 + septa + .055 * sin(4 * angle + phase),
                        .005 * size * ribs if row in (5, 6, 7, 8) else 0)
            return (1 + 0.075 * sin(5 * angle + phase),
                    0.003 * size * sin(6 * angle + phase) if row in (3, 4, 5) else 0)

        mesh.tube(rows, 18 if enhanced else 9 if detailed else 3, closed=False, axis=direction, contour=crown)
        if not (extended or enhanced):
            return
        tangent = direction.cross(Vector((1, 0, 0))).normalized()
        second = direction.cross(tangent)
        if enhanced:
            # Известковые септы поднимаются от дна чашечки к складкам венчика.
            for septum in range(12):
                angle = septum * tau / 12 + phase / 6
                side = cos(angle) * tangent + sin(angle) * second
                points = [
                    (0.092, 0.01, 0.003),
                    (0.117, 0.037, 0.0035),
                    (0.128, 0.052, 0.002),
                    (0.132, 0.060, 0.0008),
                ]
                mesh.tube([section(origin + size*(h*direction+r*side), width*size, width*size*.63, "b8ab92")
                           for h,r,width in points], 4, closed=False)
        if not extended:
            return
        for ray in range(6):
            angle = ray * tau / 6 + phase
            side = cos(angle) * tangent + sin(angle) * second
            start = origin + size * (0.122 * direction + 0.036 * side)
            elbow = origin + size * (0.174 * direction + 0.068 * side)
            end = origin + size * (0.162 * direction + (0.090 + 0.013 * sin(angle * 2)) * side)
            first_vertex = len(mesh.points)
            mesh.tube((section(start, 0.0045 * size, 0.005 * size, "d3c7ae"),
                       section(elbow, 0.003 * size, 0.004 * size, "e1d8c1"),
                       section(end, 0.0007, 0.001, "e8ddc3")), 3, closed=False)
            if enhanced:
                mesh.polyp(first_vertex, start)

    def branch(origin, direction, length, radius, depth, side_angle):
        bend = Vector((cos(side_angle), 0.14, sin(side_angle)))
        def line(t):
            return origin + length * (direction * t + bend * (0.14 * t * t))

        offsets = (0, .14, .34, .57, .79, 1) if enhanced else (0, .22, .48, .75, 1) if detailed else (0, 1)
        def axial_ribs(angle, row):
            return (1 + .07 * sin(4 * angle + .40 * row + side_angle)
                    + .055 * sin(7 * angle - .32 * row), .019 * radius * sin(3 * angle + row))
        mesh.tube((tuple(section(line(t), radius * (1 - 0.31 * t), radius * (0.94 - 0.26 * t),
                                 "8e8d7c" if t < 0.3 else "aaa087")
                         for t in offsets)), 11 if enhanced else 9 if detailed else 3,
                  closed=False, contour=axial_ribs if enhanced else None)
        if detailed:
            aperture = (direction * 0.7 + bend * 0.6).normalized()
            calyx(line(0.60) + bend * radius * 0.56, aperture, radius * 22, False)
        if depth == 0:
            calyx(line(0.98), direction, radius * 20, detailed and cup_rng.random() < 0.30)
            return
        for hand in (-1, 1):
            angle = side_angle + hand * rng.uniform(0.64, 1.38)
            lateral = Vector((cos(angle), rng.uniform(0.35, 0.71), sin(angle)))
            child = (direction * 0.55 + lateral * 0.69).normalized()
            branch(line(0.76 if hand < 0 else 0.95), child, length * rng.uniform(0.57, 0.8),
                   radius * 0.72, depth - 1, angle)

    holdfast(mesh, .29, .135, 32 if detailed else 6)
    # Нижний наружный ярус крупных чашечек формирует плотный контур колонии.
    for cup in range(8):
        angle = cup * tau / 8 + .21
        outward = Vector((cos(angle), 0, sin(angle)))
        origin = outward * .23 + Vector((0, .085 + .025 * sin(angle * 3), 0))
        calyx(origin, (outward * .48 + Vector((0, 1, 0))).normalized(), 1.5, False, basal=True)
    for stem in range(6):
        azimuth = stem * 2.39996 + rng.uniform(-0.25, 0.25)
        side = Vector((cos(azimuth), 0, sin(azimuth)))
        direction = (side * rng.uniform(0.38, 0.78) + Vector((0, 0.78, 0))).normalized()
        branch(side * 0.105 + Vector((0, 0.075, 0)), direction, rng.uniform(0.38, 0.57),
               rng.uniform(0.048, 0.061), 2, azimuth)
    return mesh.object(f"coral_{seed}_lod{0 if detailed else 2}", 0.73)


def sponge(detailed, vase, *, enhanced=False):
    mesh = Surface()
    rng = Random(143 if vase else 255)
    holdfast(mesh, .34 if vase else .40, .105, 32 if detailed else 6)
    count = 2 if vase else 7
    for index in range(count):
        azimuth = index * 2.39996
        ox = cos(azimuth)
        oz = sin(azimuth)
        radius = (0.28 if vase else 0.137) * rng.uniform(0.71, 1.08)
        height = (1.26 if vase else 0.91) * rng.uniform(0.76, 1.06) * (1 - 0.47 * index / count)
        setback = (0.26 if vase else 0.31) * (index > 0)
        max_width = 1.02 if vase else 0.69
        outer_rings = (44 if vase else 25) if enhanced else (23 if vase else 14) if detailed else (6 if vase else 4)
        inner_rings = (27 if vase else 17) if enhanced else (15 if vase else 9) if detailed else (4 if vase else 2)
        sides = (72 if vase else 36) if enhanced else (42 if vase else 22) if detailed else (9 if vase else 5)

        def point(t):
            bend = setback + (0.118 if vase else 0.074) * t * t
            return Vector((ox * bend, height * t + 0.045, oz * bend))

        def wall_radius(t):
            flare = .38 + (max_width - .38) * t
            shoulder = (.31 if vase else .59) * sin(pi * t) ** 1.22
            return radius * (flare + shoulder)

        rows = []
        for ring in range(outer_rings):
            t = ring / (outer_rings - 1)
            width = wall_radius(t)
            color = gradient("928363", "bdad88", t ** .65)
            rows.append(section(point(t), width, width * 0.91, color))
        for ring in range(inner_rings):
            t = ring / (inner_rings - 1)
            inner_width = max_width * (0.83 - 0.72 * t ** 1.75) * radius
            color = gradient("baa782", "61543f", t ** .7)
            rows.append(section(point(1 - 0.70 * t), inner_width, inner_width * 0.89, color))

        def rim(angle, row):
            height_ratio = row / (outer_rings - 1)
            ridge = sin(5 * angle + azimuth + 0.9 * height_ratio)
            folds = 0.14 * sin(3 * angle + azimuth + .17 * height_ratio) + 0.07 * ridge
            pores = 0.026 * cos(9 * angle + row * .3) * sin(0.65 * row + azimuth)
            offset = radius * (0.24 * sin(3 * angle + azimuth) + 0.11 * ridge)
            if enhanced:
                folds += .072 * sin(7 * angle + height_ratio * 8 + azimuth) * sin(pi * min(1, height_ratio))
                offset += radius * .065 * sin(8 * angle + azimuth)
            return (1 + folds + pores, offset * max(0, 1 - abs(height_ratio - 1) * 3.0))

        mesh.tube(rows, sides, closed=False, axis=(0, 1, 0), contour=rim)
        if enhanced:
            # Боковые устья имеют низкую неровную кромку и тёмную внутреннюю стенку.
            openings = 30 if vase else 15
            for opening in range(openings):
                angle = azimuth + opening * 2.39996 + .7
                fraction = .20 + .66 * opening / (openings - 1)
                radial = Vector((cos(angle), 0, -sin(angle)))
                normal = Vector((cos(angle), .08, -sin(angle))).normalized()
                contour, rise = rim(angle, fraction * (outer_rings - 1))
                width = wall_radius(fraction) * contour
                root = point(fraction) + Vector((radial.x * width, rise, radial.z * width * .91))
                rim_size = radius * (.067 if vase else .096) * (.77 + .36*abs(sin(3.1*opening + azimuth)))
                mesh.tube([section(root + normal * (rim_size * height_part), rim_size * aperture,
                                   rim_size * aperture * .76, tone)
                           for height_part, aperture, tone in ((-.28, 1.14, "aa9a80"), (.21, 1.03, "baaa8f"),
                                                                (.33, .74, "b9a990"), (.20, .49, "88745f"),
                                                                (.05, .22, "665441"), (.02, .02, "5d4d43"))],
                          10, axis=normal, closed=False,
                          contour=lambda a, row: (1 + .13 * sin(5 * a + angle + .32 * row), 0))
    name = "vase" if vase else "finger"
    return mesh.object(f"{name}_sponge_lod{0 if detailed else 2}", 0.84)


def gorgonian(detailed, _, *, enhanced=False):
    mesh = Surface()
    rng = Random(927)
    for stem in range(8 if detailed else 7):
        side = (stem - 3.5) / 3.5
        length = 1.12 + 0.45 * (1 - side * side) + rng.uniform(0, 0.18)
        phase = rng.uniform(0, tau)

        def axis(t):
            return Vector((
                side * (0.11 * t + 0.96 * t ** 1.63) + 0.052 * t * sin(phase + 5 * t),
                length * t + 0.03,
                0.135 * t * sin(phase + 3.6 * t),
            ))

        rows = 17 if detailed else 4
        roots = []
        for row in range(rows):
            t = row / (rows - 1)
            width = (0.036 + 0.006 * (1 - abs(side))) * (1 - 0.95 * t ** 0.9)
            roots.append(section(axis(t), width, width * 0.87, "876754" if t < 0.5 else "aa8267"))
        mesh.tube(roots, 8 if detailed else 4, closed=False)
        for twig in range(10 if detailed else 4):
            t = 0.15 + (0.77 if detailed else 0.73) * twig / (9 if detailed else 3)
            hand = (-1, 1)[twig % 2]
            begin = axis(t)
            tip_x = hand * (0.082 + 0.133 * sin(pi * t)) * rng.uniform(0.78, 1.17)
            tip_y = rng.uniform(0.12, 0.25)
            tip_z = rng.uniform(-0.042, 0.063)

            def shoot(u):
                return begin + Vector((tip_x * u ** 1.35, tip_y * u, tip_z * u + 0.014 * sin(pi * u)))

            rows = 6 if enhanced else 5 if detailed else 2
            mesh.tube([section(shoot(i / (rows - 1)), 0.015 - 0.0125 * i / (rows - 1),
                               0.014 - 0.012 * i / (rows - 1), "bb9071")
                       for i in range(rows)], 8 if enhanced else 6 if detailed else 4, closed=False,
                      contour=(lambda a, row: (1+.12*cos(4*a+phase+.24*row), 0)) if enhanced else None)
            if not detailed:
                continue
            for polyp in range(5 if enhanced else 4):
                u = 0.30 + polyp * .15 if enhanced else 0.38 + polyp * 0.16
                center = shoot(u)
                lift = Vector((hand * (0.40 + 0.04 * polyp), 0.74, (-1) ** polyp * 0.36)).normalized()
                if enhanced:
                    mesh.tube((section(center, .0037, .0047, "9e755e"),
                               section(center + lift * .015, .0046, .0055, "b68c72"),
                               section(center + lift * .031, .0068, .0066, "dab093"),
                               section(center + lift * .026, .0044, .0042, "be9778"),
                               section(center + lift * .024, .0016, .0021, "805649")),
                              9, closed=False, axis=lift,
                              contour=lambda a, row: (1 + .14 * sin(8*a+phase), .0024 * sin(8*a+phase) if row==2 else 0))
                    for lobe in range(4 if polyp % 2 == 0 else 0):
                        spread = Vector((cos(lobe*pi/2 + phase), 0, sin(lobe*pi/2 + phase)))
                        base = center + lift*.028 + spread*.0048
                        first_vertex = len(mesh.points)
                        mesh.tube((section(base, .0017, .0019, "c6a484"),
                                   section(base + lift*.004 + spread*.003, .0013, .0015, "dcb297"),
                                   section(base + lift*.006 + spread*.005, .0005, .0006, "ebc5a9")), 3, closed=False)
                        mesh.polyp(first_vertex, base)
                else:
                    mesh.tube((section(center, .0037, .0048, "a68069"),
                               section(center + lift * .017, .0043, .0056, "c59a7f"),
                               section(center + lift * .029, .0020, .0030, "d3af8e")), 5, closed=False)
    return mesh.object(f"gorgonian_lod{0 if detailed else 2}", 0.72)


def anemone(detailed, _, *, enhanced=False):
    mesh = Surface()
    rng = Random(418)
    crown = (
        ((0, 0.007, 0), 0.16, 0.145, "7a645e"),
        ((-0.012, 0.046, 0), 0.146, 0.132, "8a7169"),
        ((-0.020, 0.108, 0.006), 0.118, 0.113, "947871"),
        ((-0.019, 0.177, 0.009), 0.101, 0.101, "a18478"),
        ((-0.012, 0.242, 0.008), 0.128, 0.116, "a88d80"),
        ((0.014, 0.302, 0.012), 0.153, 0.143, "ae9081"),
        ((0.016, 0.337, 0.012), 0.181, 0.159, "bca18d"),
        ((0.015, 0.341, 0.011), 0.143, 0.131, "c1a893"),
        ((0.012, 0.340, 0.011), 0.052, 0.051, "aa826c"),
        ((0.011, 0.337, 0.011), 0.009, 0.009, "774e49"),
    )
    if not detailed:
        crown = tuple(crown[i] for i in (0, 2, 4, 6, 9))
    mesh.tube(crown, 40 if enhanced else 26 if detailed else 9, closed=False, axis=(0, 1, 0),
              contour=lambda a, row: (1 + .083 * sin(7 * a + row * .43), .004 * sin(5 * a + row * .18)))
    count = 96 if enhanced else 72 if detailed else 18
    for i in range(count):
        fraction = i / count
        azimuth = i * 2.39996 + rng.uniform(-0.06, 0.06)
        tier = int(fraction * 4) / 3
        start_radius = 0.167 - 0.112 * tier
        height = (0.103 + 0.102 * tier) * rng.uniform(0.77, 1.14)
        reach = (0.09 - 0.043 * tier) * rng.uniform(0.9, 1.28)
        sections = []
        rows = 12 if enhanced else 7 if detailed else 3
        for row in range(rows):
            t = row / (rows-1)
            r = start_radius + reach * (0.54 * t + 0.46 * sin(0.5 * pi * t))
            a = azimuth + 0.22 * t * t * sin(i * 1.4)
            y = 0.341 + height * (sin(0.58 * pi * t) - 0.11 * t * t)
            width = (0.0106 - 0.0032 * tier) * (1 - 0.95 * t ** 1.48)
            if enhanced:
                width *= 1 + .13*cos(t*5*pi+i*.71)*sin(pi*t)
                a += .09 * sin(pi*t)*sin(i*4.2+t*6)
            tone = "ac8878" if t < 0.29 else ("c9aa93" if t < 0.75 else "dfc0a7")
            sections.append(section((0.014 + r * cos(a), y, 0.012 + r * sin(a)), width, width * 0.95, tone))
        mesh.tube(sections, 8 if enhanced else 5 if detailed else 3, closed=False,
                  contour=(lambda a,row: (1+.105*sin(a*3+.44*row+i*.25), 0)) if enhanced else None)
    if enhanced:
        # Радиальные тяжи мягкой ткани окружают отверстие орального диска.
        for fold in range(12):
            angle = fold*tau/12
            direction = Vector((cos(angle), 0, sin(angle)))
            center = Vector((.013, .339, .011))
            mesh.tube((section(center+direction*.025, .0025, .0035, "9a7062"),
                       section(center+direction*.072+Vector((0,.009,0)), .0055, .0075, "bd9b83"),
                       section(center+direction*.112, .0020, .0030, "b7907c")), 7)
    return mesh.object(f"anemone_lod{0 if detailed else 2}", 0.58)


def brittle_star(detailed, _, *, enhanced=False):
    mesh = Surface()
    rng = Random(7752)
    mesh.tube(
        (section((0, 0.013, 0), 0.040, 0.040, "85634f"),
         section((0, 0.024, 0), 0.057, 0.053, "9e775d"),
         section((0, 0.045, 0), 0.066, 0.063, "b18a6a"),
         section((0, 0.052, 0), 0.052, 0.052, "bd9672"),
         section((0, 0.056, 0), 0.008, 0.008, "cf9e79")),
        20 if detailed else 10, axis=(0, 1, 0),
        contour=lambda angle, _row: (1 + .091 * cos(5 * angle), 0),
    )
    for arm in range(5):
        azimuth = arm * tau / 5 + rng.uniform(-0.1, 0.1)
        phase = rng.uniform(0, tau)
        length = rng.uniform(0.34, 0.41)
        rows = 31 if enhanced else 27 if detailed else 9
        body = []
        for row in range(rows):
            t = row / (rows - 1)
            angle = azimuth + t * 0.61 * sin(t * 4.7 + phase)
            radius = 0.046 + length * t
            y = 0.028 + 0.012 * sin(8 * t + phase) * t
            width = (0.024 * (1 - t) ** 1.15 + 0.0007) * (1.04 if row % 2 == 0 else 0.88)
            point = Vector((cos(angle) * radius, y, sin(angle) * radius))
            tone = "ab755b" if row % 2 == 0 else "926650"
            body.append(section(point, width, width * 0.78, tone))
            if not detailed or row < 2 or row % 2:
                continue
            if enhanced:
                tangent = Vector((cos(angle), 0, sin(angle)))
                cap = point + Vector((0, width*.70, 0))
                mesh.tube((section(cap-tangent*.008, width*.34, width*.42, "9d6551"),
                           section(cap+Vector((0,.002,0)), width*.48, width*.58, "ce9b73"),
                           section(cap+tangent*.007, width*.23, width*.27, "b58261")), 5)
            for side in (-1, 1):
                offset = Vector((-sin(angle) * side, 0.4, cos(angle) * side)) * width
                root = section(point + offset*.65, width*.26, width*.31, "be866a")
                tip = section(point + offset*1.8+Vector((0,.004,0)), .00045, .0006, "d2a084")
                if enhanced:
                    joint = section(point + offset*1.19+Vector((0,.004,0)), width*.19, width*.22, "bc825f")
                    mesh.tube((root, joint, tip), 7, closed=False)
                    spine = -1 if row % 4 == 0 else 1
                    base = point + offset*.73 + Vector((cos(angle), .12, sin(angle)))*(spine*.005)
                    mesh.tube((section(base, width*.17, width*.21, "ac7859"),
                               section(base + offset*.5 + Vector((0,.004,0)), width*.13, width*.14, "c5916b"),
                               section(base + offset*(.85+.13*spine) + Vector((0,.012,0)), .00045, .0006, "d2a084")),
                              5, closed=False)
                else:
                    mesh.tube((root, tip), 4, closed=False)
        mesh.tube(body, 9 if enhanced else 7 if detailed else 4, closed=False)
        ray = Vector((cos(azimuth), 0, sin(azimuth)))
        if detailed:
            shield = (section(ray * 0.019 + Vector((0, 0.057, 0)), 0.005, 0.003, "bc8e70"),
                      section(ray * 0.038 + Vector((0, 0.056, 0)), 0.011, 0.005, "d5a881"),
                      section(ray * 0.061 + Vector((0, 0.048, 0)), 0.0025, 0.002, "ba8a6e"))
            mesh.tube(shield, 5)
    return mesh.object(f"brittle_star_lod{0 if detailed else 2}", 0.73)
