package com.rangeshot.app

import android.content.Context
import com.rangeshot.golfcore.Club
import com.rangeshot.golfcore.LandingSurface
import com.rangeshot.golfcore.ShotRecord
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class ShotStore(context: Context) {
    private val file = File(context.filesDir, "shots.json")

    fun load(): List<ShotRecord> {
        if (!file.exists()) return emptyList()
        return runCatching {
            val array = JSONArray(file.readText())
            buildList {
                for (i in 0 until array.length()) {
                    add(fromJson(array.getJSONObject(i)))
                }
            }.sortedByDescending { it.createdAtMillis }
        }.getOrDefault(emptyList())
    }

    fun save(record: ShotRecord) {
        val all = load().filter { it.id != record.id } + record
        val array = JSONArray()
        all.sortedByDescending { it.createdAtMillis }.forEach { array.put(toJson(it)) }
        file.writeText(array.toString())
    }

    private fun toJson(record: ShotRecord) = JSONObject().apply {
        put("id", record.id)
        put("createdAtMillis", record.createdAtMillis)
        put("cameraDistanceFeet", record.cameraDistanceFeet)
        put("ballSpeedMph", record.ballSpeedMph)
        put("startDirectionDegrees", record.startDirectionDegrees)
        put("launchAngleDegrees", record.launchAngleDegrees)
        put("carryYards", record.carryYards)
        put("lateralYards", record.lateralYards)
        put("surface", record.surface.name)
        put("clipFileName", record.clipFileName)
        put("club", record.club.name)
        put("spinRpm", record.spinRpm)
        put("apexYards", record.apexYards)
        put("totalYards", record.totalYards)
        put("rollYards", record.rollYards)
    }

    private fun fromJson(obj: JSONObject) = ShotRecord(
        id = obj.getString("id"),
        createdAtMillis = obj.getLong("createdAtMillis"),
        cameraDistanceFeet = obj.getDouble("cameraDistanceFeet"),
        ballSpeedMph = obj.getDouble("ballSpeedMph"),
        startDirectionDegrees = obj.getDouble("startDirectionDegrees"),
        launchAngleDegrees = obj.getDouble("launchAngleDegrees"),
        carryYards = obj.getDouble("carryYards"),
        lateralYards = obj.getDouble("lateralYards"),
        surface = LandingSurface.valueOf(obj.getString("surface")),
        clipFileName = obj.optString("clipFileName"),
        club = runCatching { Club.valueOf(obj.getString("club")) }.getOrDefault(Club.IRON7),
        spinRpm = obj.optDouble("spinRpm", 4000.0),
        apexYards = obj.optDouble("apexYards", 0.0),
        totalYards = obj.optDouble("totalYards", obj.getDouble("carryYards")),
        rollYards = obj.optDouble("rollYards", 0.0),
    )
}
