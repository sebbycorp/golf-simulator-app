package com.rangeshot.golfcore

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

object FlightModel {
    const val BACKSPIN_RPM = 4000.0

    fun fly(input: ShotInput): FlightResult {
        val speed = input.ballSpeedMph * 0.44704
        val launch = input.launchAngleDegrees * PI / 180.0
        val direction = input.startDirectionDegrees * PI / 180.0
        var vx = speed * cos(launch) * cos(direction)
        var vy = speed * sin(launch)
        var vz = speed * cos(launch) * sin(direction)
        var x = 0.0
        var y = 0.0
        var z = 0.0

        val dt = 0.005
        val mass = 0.04593
        val radius = 0.02134
        val area = PI * radius * radius
        val rho = 1.225
        val spin = max(input.spinRpm, 0.0) * 2.0 * PI / 60.0
        val g = 9.80665

        var steps = 0
        var time = 0.0
        var apexMeters = 0.0
        val trajectory = mutableListOf(TrajectoryPoint(0.0, 0.0, 0.0, 0.0))
        var landingSpeed = 0.0

        while (steps < 20_000) {
            steps += 1
            val v = max(sqrt(vx * vx + vy * vy + vz * vz), 0.001)
            val drag = 0.5 * rho * 0.12 * area * v * v
            val lift = 0.5 * rho * 0.42 * area * v * spin * radius
            val ax = -(drag / mass) * (vx / v)
            val ay = -g - (drag / mass) * (vy / v) + (lift / mass) * (vx / v)
            val az = -(drag / mass) * (vz / v)

            val previousY = y
            vx += ax * dt
            vy += ay * dt
            vz += az * dt
            x += vx * dt
            y += vy * dt
            z += vz * dt
            time += dt
            apexMeters = max(apexMeters, y)

            if (steps % 4 == 0) {
                trajectory += TrajectoryPoint(
                    timeSeconds = time,
                    carryYards = max(x, 0.0) / 0.9144,
                    heightYards = max(y, 0.0) / 0.9144,
                    lateralYards = z / 0.9144,
                )
            }

            if (y <= 0.0 && steps > 1) {
                val fraction = previousY / max(previousY - y, 0.0001)
                x -= vx * dt * (1.0 - fraction)
                z -= vz * dt * (1.0 - fraction)
                y = 0.0
                landingSpeed = hypot(vx, vz)
                trajectory += TrajectoryPoint(
                    timeSeconds = time,
                    carryYards = max(x, 0.0) / 0.9144,
                    heightYards = 0.0,
                    lateralYards = z / 0.9144,
                )
                break
            }
        }

        val carryYards = max(x, 0.0) / 0.9144
        val lateralYards = z / 0.9144
        val surface = LandingMap.surface(carryYards, lateralYards)
        val roll = RollModel.rollYards(landingSpeed, input.club, surface)
        val rolled = RollModel.rolloutPoint(carryYards, lateralYards, roll)
        val display = LandingMap.displayPoint(rolled.first, rolled.second)
        return FlightResult(
            carryYards = carryYards,
            lateralYards = lateralYards,
            surface = surface,
            displayCarryYards = display.first,
            displayLateralYards = display.second,
            apexYards = apexMeters / 0.9144,
            rollYards = roll,
            totalYards = carryYards + roll,
            totalLateralYards = rolled.second,
            trajectory = trajectory,
            club = input.club,
        )
    }
}

object RollModel {
    fun surfaceFactor(surface: LandingSurface): Double = when (surface) {
        LandingSurface.GREEN -> 0.42
        LandingSurface.FAIRWAY -> 0.62
        LandingSurface.ROUGH -> 0.28
        LandingSurface.BUNKER -> 0.06
    }

    fun rollYards(horizontalSpeedMps: Double, club: Club, surface: LandingSurface): Double {
        val speed = max(horizontalSpeedMps, 0.0)
        val meters = speed * club.rollFactor * surfaceFactor(surface) * 1.15
        return max(meters / 0.9144, 0.0)
    }

    fun rolloutPoint(carryYards: Double, lateralYards: Double, rollYards: Double): Pair<Double, Double> {
        val distance = hypot(carryYards, lateralYards)
        if (distance <= 0.001) return carryYards + rollYards to lateralYards
        val scale = (distance + rollYards) / distance
        return carryYards * scale to lateralYards * scale
    }
}

object LandingMap {
    const val LENGTH_YARDS = 300.0
    const val WIDTH_YARDS = 80.0

    fun surface(carryYards: Double, lateralYards: Double): LandingSurface {
        if (carryYards > LENGTH_YARDS || kotlin.math.abs(lateralYards) > WIDTH_YARDS / 2) {
            return LandingSurface.ROUGH
        }
        if (carryYards in 140.0..165.0 && kotlin.math.abs(lateralYards) <= 12) {
            return LandingSurface.GREEN
        }
        if (carryYards in 145.0..160.0 && lateralYards in 13.0..22.0) {
            return LandingSurface.BUNKER
        }
        if (kotlin.math.abs(lateralYards) <= 18) {
            return LandingSurface.FAIRWAY
        }
        return LandingSurface.ROUGH
    }

    fun displayPoint(carryYards: Double, lateralYards: Double): Pair<Double, Double> {
        val carry = carryYards.coerceIn(0.0, LENGTH_YARDS)
        val lateral = lateralYards.coerceIn(-WIDTH_YARDS / 2, WIDTH_YARDS / 2)
        return carry to lateral
    }
}
