import { V, track, smooth, gate, mix, clamp, attackOrigin } from './timeline.js'
const { sin, cos, max } = Math

// Lens widths in world units at the plane of interest (16:9 reference composition).
export function cameraPose(s, camera, orbit, calm = false) {
  const { t, a, second, h, shock, age } = s
  let x, y, z, width, az, el
  if (!second) {
    x = track(
      a,
      [
        [0, -0.9],
        [0.7, -0.44],
        [1.53, 0.101],
        [2.362, 1.06],
        [2.91, 0.26],
        [3.62, 0.486],
        [4.33, 0.01],
        [4.867, 0.429],
        [5.4, 0.608],
        [5.931, 0.218],
        [6.7, 0.87],
        [7.12, 0.63],
        [7.79, 1.4],
        [8.288, 1.94],
        [8.583, 2.665],
        [9.181, 3.148],
        [10.2, 3.32]
      ],
      0.39
    )
    y = track(a, [
      [0, 1.043],
      [1.78, 0.99],
      [2.87, 1.08],
      [4.3, 0.958],
      [5.254, 1.09],
      [6.85, 0.994],
      [7.8, 1.306],
      [8.15, 1.69],
      [8.45, 1.164],
      [9.783, 0.859]
    ])
    z = track(a, [
      [0, 0.196],
      [2.023, 0.273],
      [3.067, 0],
      [6.224, 0],
      [7.076, 0.467],
      [7.71, 0],
      [8.4, 0.012],
      [9.983, 0.33]
    ])
    width = track(
      a,
      [
        [0, 11.29],
        [0.273, 10.71],
        [1.68, 11.494],
        [2.48, 11.71],
        [3.123, 13.34],
        [3.486, 12.09],
        [4.5, 14.1],
        [5.313, 13.05],
        [6.347, 13.97],
        [6.79, 12.644],
        [7.247, 15.16],
        [7.769, 13.46],
        [8.157, 11.65],
        [8.437, 10.93],
        [8.949, 14.822],
        [9.817, 15.148],
        [10.2, 12.584]
      ],
      0.74
    )
    az = track(
      a,
      [
        [0, -0.665],
        [2.54, -0.824],
        [3.66, -0.601],
        [4.73, -0.707],
        [6.36, -0.819],
        [7.32, -0.663],
        [8.137, -0.487],
        [8.774, -0.758],
        [10.19, -0.898]
      ],
      0.29
    )
    el = track(
      a,
      [
        [0, 0.658],
        [2.51, 0.717],
        [3.32, 0.602],
        [4.286, 0.637],
        [5.976, 0.752],
        [6.741, 0.63],
        [7.402, 0.653],
        [8.201, 0.384],
        [8.531, 0.468],
        [9.62, 0.725],
        [10.2, 0.774]
      ],
      0.65
    )
  } else {
    x = track(
      a,
      [
        [10.2, -1.53],
        [10.57, -0.89],
        [10.917, -0.221],
        [11.167, 0.89],
        [11.836, 0.987],
        [13.851, 0.931],
        [14.344, 1.345],
        [15.4, 1.684]
      ],
      0.61
    )
    y = track(
      a,
      [
        [10.2, 3.73],
        [10.57, 3.56],
        [10.91, 2.32],
        [11.16, 1.065],
        [12.12, 1.048],
        [13.72, 1.073],
        [14.28, 1.02],
        [15.4, 0.961]
      ],
      0.83
    )
    z = track(a, [
      [10.2, 0.431],
      [11.15, 0.13],
      [13.72, 0.16],
      [14.483, 0.298],
      [15.4, 0.211]
    ])
    width = track(
      a,
      [
        [10.2, 10.15],
        [10.6, 12.46],
        [10.917, 13.93],
        [11.166, 10.75],
        [11.439, 12.04],
        [12.445, 10.517],
        [13.848, 9.375],
        [14.072, 9.187],
        [14.413, 12.802],
        [15.4, 14.01]
      ],
      0.61
    )
    az = track(
      a,
      [
        [10.2, 0.293],
        [10.97, 0.629],
        [11.315, 0.671],
        [13.89, 0.839],
        [14.51, 0.709],
        [15.4, 0.627]
      ],
      0.36
    )
    el = track(
      a,
      [
        [10.2, 0.205],
        [10.794, 0.299],
        [11.16, 0.522],
        [12.3, 0.464],
        [13.9, 0.436],
        [14.216, 0.557],
        [15.4, 0.612]
      ],
      0.606
    )
  }
  const j = calm ? 0 : shock
  const small = 1 - smooth(0.7, 1.68, camera.aspect)
  const snap = (h?.side || 1) * j
  const swish = gate(t, 10.013, 10.189, 10.2, 10.345)
  const wind = gate(t, 7.69, 8.312, 8.401, 8.76) + gate(t, 13.353, 13.86, 13.94, 14.213)
  width *= 1 - (calm ? 0 : 0.068 * s.kick + 0.019 * j - 0.012 * wind + 0.145 * swish)
  // Keep the complete action legible on narrow displays without a letterbox.
  const wide = smooth(1.15, 1.79, camera.aspect)
  const reach = gate(t, 3.79, 4.66, 6.19, 6.66) + gate(t, 7.04, 7.97, 9.94, 10.2)
  width *= max(1, camera.aspect / 1.78) * mix(1.045, 0.755, small) * orbit.zoom
  width *= 1 + wide * (0.056 + 0.045 * reach)
  y -= wide * (0.107 + 0.19 * reach)
  az += orbit.az + small * (second ? 0.131 : -0.133)
  el = clamp(el + orbit.el + small * 0.066, 0.145, 1.44)
  const horizontal = width * (1 + 0.225 * small)
  const d = horizontal / (2 * Math.tan((21.7 * Math.PI) / 180))
  camera.fov = (2 * Math.atan(width / (2 * d * camera.aspect)) * 180) / Math.PI
  const aim = V(x, y, z)
  aim.x += snap * (0.057 * sin(129 * age + 1.4) + 0.043 * sin(72 * age)) + 0.053 * j
  aim.z += snap * (0.043 * cos(101 * age) + 0.023 * sin(53 * age))
  aim.y += j * (0.07 * sin(89 * age + 0.531) - 0.068 * cos(53 * age)) - 0.053 * s.kick * (calm ? 0 : 1)
  camera.position
    .set(sin(az) * cos(el), sin(el), cos(az) * cos(el))
    .multiplyScalar(d)
    .add(aim)
  camera.lookAt(aim)
  camera.rotateZ(calm ? 0 : 0.013 * wind + 0.013 * snap * cos(76 * age) + 0.012 * j * sin(48 * age))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const focus = h ? attackOrigin(h).project(camera) : V()
  s.screenFocus = focus
  s.swish = swish
}
