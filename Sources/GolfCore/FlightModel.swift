import Foundation

public enum FlightModel {
    public static let backspinRpm = 4000.0

    public static func fly(_ input: ShotInput) -> FlightResult {
        let speed = input.ballSpeedMph * 0.44704
        let launch = input.launchAngleDegrees * .pi / 180
        let direction = input.startDirectionDegrees * .pi / 180
        var vx = speed * cos(launch) * cos(direction)
        var vy = speed * sin(launch)
        var vz = speed * cos(launch) * sin(direction)
        var x = 0.0
        var y = 0.0
        var z = 0.0

        let dt = 0.005
        let mass = 0.04593
        let radius = 0.02134
        let area = Double.pi * radius * radius
        let rho = 1.225
        let spin = backspinRpm * 2 * Double.pi / 60
        let g = 9.80665

        var steps = 0
        while steps < 20_000 {
            steps += 1
            let v = max(sqrt(vx * vx + vy * vy + vz * vz), 0.001)
            let drag = 0.5 * rho * 0.24 * area * v * v
            let lift = 0.5 * rho * 0.18 * area * v * spin * radius
            let ax = -(drag / mass) * (vx / v)
            let ay = -g - (drag / mass) * (vy / v) + (lift / mass) * (vx / v)
            let az = -(drag / mass) * (vz / v)

            let previousY = y
            vx += ax * dt
            vy += ay * dt
            vz += az * dt
            x += vx * dt
            y += vy * dt
            z += vz * dt

            if y <= 0, steps > 1 {
                let fraction = previousY / max(previousY - y, 0.0001)
                x -= vx * dt * (1 - fraction)
                z -= vz * dt * (1 - fraction)
                break
            }
        }

        let carryYards = max(x, 0) / 0.9144
        let lateralYards = z / 0.9144
        let surface = LandingMap.surface(carryYards: carryYards, lateralYards: lateralYards)
        let display = LandingMap.displayPoint(carryYards: carryYards, lateralYards: lateralYards)
        return FlightResult(
            carryYards: carryYards,
            lateralYards: lateralYards,
            surface: surface,
            displayCarryYards: display.carry,
            displayLateralYards: display.lateral
        )
    }
}
