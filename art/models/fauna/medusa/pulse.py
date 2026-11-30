import math


def stroke(phase):
    def ease(t):
        t = min(1, max(0, t))
        return t ** 3 * (t * (6 * t - 15) + 10)

    t = phase / math.tau % 1
    return ease(t / .23) * (1 - ease((t - .23) / .47))


def pulse_scale(part, phase):
    width = 1 - .108 * stroke(phase)
    height = 1 + (.132 * stroke(phase) if part == "mesoglea" else .027 * stroke(phase - .43))
    return width, height, width


def pulse_weights(part, phase):
    angle = phase - (.48 if part == "oral_arms" else 1.02)
    return math.cos(angle), math.sin(angle)
