from math import pi, sin

from surface import Surface, section


def detailed_krill(*, enhanced=False):
    mesh = Surface()
    paddles = []
    # Рострум, щит и шесть отдельных брюшных пластин образуют общий несущий профиль.
    carapace = (
        ((-0.514, 0.130, 0), 0.009, 0.009, "896354"),
        ((-0.456, 0.112, 0), 0.049, 0.062, "bc8879"),
        ((-0.386, 0.111, 0), 0.079, 0.088, "cfab9c"),
        ((-0.289, 0.084, 0), 0.091, 0.105, "d3b8aa"),
        ((-0.181, 0.059, 0), 0.082, 0.097, "bea69b"),
        ((-0.098, 0.034, 0), 0.066, 0.082, "a98779"),
    )
    if enhanced:
        carapace = (carapace[0], carapace[1], ((-.425,.111,0),.069,.076,"c69a89"),
                    carapace[2], ((-.340,.101,0),.088,.099,"d2b7a9"), carapace[3],
                    ((-.236,.076,0),.090,.104,"c5ad9e"), carapace[4], carapace[5])
    mesh.tube(carapace, 20 if enhanced else 16,
              contour=(lambda a, row: (1+.055*sin(5*a+.8*row), 0)) if enhanced else None)
    plates = [
        (-0.112, 0.022, 0.082),
        (-0.026, -0.009, 0.077),
        (0.068, -0.031, 0.069),
        (0.156, -0.046, 0.060),
        (0.238, -0.048, 0.046),
        (0.316, -0.039, 0.032),
        (0.422, -0.018, 0.018),
    ]
    for index, ((x, y, radius), (nx, ny, next_radius)) in enumerate(zip(plates, plates[1:])):
        midpoint = ((x + nx) * 0.5, (y + ny) * 0.5, 0)
        shell = (
            section((x, y, 0), radius * 0.72, radius * 0.89, "a48273"),
            section(midpoint, radius * 0.84, radius * 0.96, "ccb0a0"),
            section((nx + 0.007, ny, 0), next_radius * 0.86, next_radius, "bd9c89"),
        )
        if enhanced:
            # Каждая перекрывающаяся пластина включает утолщение и узкую заднюю кромку.
            joint = (x + .22*(nx-x), y + .28*(ny-y), 0)
            lip = (nx - .16*(nx-x), ny + .08*(y-ny), 0)
            shell = (shell[0], section(joint, radius*.79, radius*.94, "c39f8e"), shell[1],
                     section(lip, radius*.81, radius*.97, "dbc1ae"), shell[2])
        mesh.tube(shell, 10 if enhanced else 8, closed=False,
                  contour=(lambda a, row: (1+.07*sin(3*a+.4*row), 0)) if enhanced else None)
        if index == len(plates) - 2:
            continue
        for side in (-1, 1):
            start = (midpoint[0] - 0.015, midpoint[1] - radius * 0.78, side * radius * 0.36)
            first_vertex = len(mesh.points)
            elbow = (start[0]+.025,start[1]-.044,side*.053)
            end = (start[0]+.052,start[1]-.071+.007*index,side*.076)
            swimming = (section(start, .009, .008, "a28074"),
                        section(elbow, .007, .012, "c8a694"), section(end, .0019, .0032, "bea799"))
            if enhanced:
                arch = (elbow[0]+.013, elbow[1]-.013, elbow[2]+side*.008)
                swimming = (*swimming[:2], section(arch, .0062, .0129, "d3b29f"), swimming[2])
            mesh.tube(swimming, 8 if enhanced else 4, closed=False)
            if enhanced:
                # Две плавательные ветви и бахрома щетинок расширяют рабочий гребок.
                for branch in (-1, 1):
                    joint = (elbow[0]+.012, elbow[1]-.007, elbow[2]+branch*side*.009)
                    tip = (end[0]+.016, end[1]+branch*.005, end[2]+branch*side*.015)
                    mesh.tube((section(elbow,.007,.008,"bc967f"),
                               section(joint,.0055,.009,"d1b19d"),
                               section(tip,.0011,.0024,"d9ba9e")), 7, closed=False)
                    for bristle in range(7):
                        t=(bristle+.6)/8
                        base = tuple(a+(b-a)*t for a,b in zip(joint,tip))
                        mid = (base[0]+.006, base[1]-.008, base[2]+branch*side*.005)
                        finish = (mid[0]+.007,mid[1]-.009,mid[2]+branch*side*.003)
                        mesh.tube((section(base,.0009,.001,"c6a595"),
                                   section(mid,.00065,.0007,"d6b79e"),
                                   section(finish,.0002,.00023,"dbc2a6")), 3, closed=False)
                paddles.append((first_vertex, len(mesh.points), (start[0], start[1], index+1)))

    for side in (-1, 1):
        # Выступающий глаз, членистая антенна и пять ножек кормовой корзины.
        mesh.tube(
            (
                section((-0.444, 0.145, side * 0.057), 0.009, 0.009, "50372e"),
                section((-0.427, 0.15, side * 0.077), 0.029, 0.024, "282425"),
                section((-0.411, 0.155, side * 0.103), 0.021, 0.022, "201e21"),
                section((-0.405, 0.155, side * 0.113), 0.003, 0.003, "1c1b1c"),
            ), 10 if enhanced else 8,
        )
        mesh.tube(
            (
                section((-0.461, 0.122, side * 0.048), 0.0064, 0.0048, "9d7869"),
                section((-0.546, 0.133, side * 0.087), 0.0041, 0.0040, "b39a83"),
                section((-0.649, 0.165, side * 0.117), 0.0027, 0.0029, "bcaa91"),
                section((-0.770, 0.177, side * 0.153), 0.0007, 0.0007, "c7b597"),
            ), 5 if enhanced else 4,
        )
        for leg in range(5):
            x = -0.369 + 0.044 * leg
            y = -0.003 - 0.006 * leg
            splay = 0.012 * sin(0.9 * leg)
            mesh.tube(
                (
                    section((x, y, side * 0.038), 0.007, 0.010, "a77465"),
                    section((x + 0.009, y - 0.045, side * (0.065 + splay)), 0.006, 0.008, "b99a8b"),
                    section((x + 0.038, y - 0.103 + 0.005 * leg, side * (0.079 + splay)),
                            0.0017, 0.0025, "c3a894"),
                ), 5 if enhanced else 4, closed=False,
            )
            if enhanced:
                # Плавательная ветвь и кормовая ветвь расходятся около последнего сочленения.
                mesh.tube(
                    (section((x+.018,y-.057,side*(.063+splay)),.0039,.0048,"b79584"),
                     section((x+.032,y-.077,side*(.055+splay)),.0029,.0063,"c5a38d"),
                     section((x+.048,y-.091+.004*leg,side*(.052+splay)),.0010,.0017,"d1b5a1")),
                    5, closed=False,
                )
        for span in (0.051, 0.103):
            mesh.tube(
                (
                    section((0.408, -0.018, side * 0.013), 0.006, 0.010, "ae8f7d"),
                    section((0.473, -0.004, side * span * 0.62), 0.004, 0.026, "bca699"),
                    section((0.553, 0.014, side * span), 0.0014, 0.009, "c8b5a4"),
                ), 7 if enhanced else 5, closed=False,
                contour=(lambda a, row: (1+.07*sin(4*a+row*pi*.5), 0)) if enhanced else None,
            )
    mesh.tube(
        (
            section((0.410, -0.017, 0), 0.009, 0.016, "ad927f"),
            section((0.479, -0.007, 0), 0.006, 0.020, "c1a99a"),
            section((0.560, 0.014, 0), 0.001, 0.002, "c6b3a0"),
        ), 7 if enhanced else 5, closed=False,
    )
    obj = mesh.object("krill_lod0", 0.41)
    if enhanced:
        joints = obj.data.attributes.new("_pleopod", "FLOAT_VECTOR", "POINT")
        for lo, hi, control in paddles:
            for vertex in range(lo, hi):
                joints.data[vertex].vector = control
    return obj


def distant_krill():
    mesh = Surface()
    mesh.tube(
        (
            section((-0.48, 0.105, 0), 0.015, 0.028, "98715d"),
            section((-0.371, 0.109, 0), 0.079, 0.092, "b4876f"),
            section((-0.141, 0.046, 0), 0.078, 0.097, "c7ab99"),
            section((0.053, -0.026, 0), 0.052, 0.067, "b19786"),
            section((0.239, -0.048, 0), 0.034, 0.045, "a78875"),
            section((0.423, -0.018, 0), 0.017, 0.022, "a79281"),
        ), 3,
    )
    for side in (-1, 1):
        corners = ((0.413, -0.017, 0), (0.553, 0.014, side * 0.104), (0.526, 0.004, side * 0.032))
        mesh.panel(corners if side > 0 else corners[::-1], "c0aa99")
        antenna = ((-0.45, 0.116, side * 0.05), (-0.44, 0.124, side * 0.054), (-0.77, 0.177, side * 0.152))
        mesh.panel(antenna if side > 0 else antenna[::-1], "a08370")
    mesh.panel(((0.40, -0.017, -0.020), (0.40, -0.017, 0.020), (0.558, 0.013, 0)), "bfad9c")
    return mesh.object("krill_lod2", 0.51)
