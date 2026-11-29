package com.classflow.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class ClassReminderScheduler {

    private static final int MAX_ALARMS = 60;
    private static volatile int lastScheduledCount = 0;

    public static int getLastScheduledCount() {
        return lastScheduledCount;
    }

    public static class ClassOccurrence {
        public String name;
        public String room;
        public String teacher;
        public String startHM;
        public String endHM;
        public int startPeriod;
        public int endPeriod;
        public String color;
        public long startMillis;
        public long endMillis;
    }

    public static Calendar parseMonday(String iso) {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (iso != null) {
            String[] parts = iso.trim().split("-");
            if (parts.length == 3) {
                try {
                    int y = Integer.parseInt(parts[0]);
                    int m = Integer.parseInt(parts[1]);
                    int d = Integer.parseInt(parts[2]);
                    cal.set(y, m - 1, d, 0, 0, 0);
                } catch (Exception ignored) {}
            }
        }
        int dow = cal.get(Calendar.DAY_OF_WEEK); // Sun=1, Mon=2..Sat=7
        int diffToMon = (dow == Calendar.SUNDAY) ? -6 : (Calendar.MONDAY - dow);
        cal.add(Calendar.DAY_OF_MONTH, diffToMon);
        return cal;
    }

    public static int computeWeekForDate(Calendar targetDate, Calendar semesterMonday, int totalWeeks) {
        Calendar tMon = (Calendar) targetDate.clone();
        tMon.set(Calendar.HOUR_OF_DAY, 0);
        tMon.set(Calendar.MINUTE, 0);
        tMon.set(Calendar.SECOND, 0);
        tMon.set(Calendar.MILLISECOND, 0);
        int dow = tMon.get(Calendar.DAY_OF_WEEK);
        int diffToMon = (dow == Calendar.SUNDAY) ? -6 : (Calendar.MONDAY - dow);
        tMon.add(Calendar.DAY_OF_MONTH, diffToMon);

        long diffDays = Math.round((tMon.getTimeInMillis() - semesterMonday.getTimeInMillis()) / 86400000.0);
        int week = (int) Math.floor(diffDays / 7.0) + 1;
        if (week < 1) return 1;
        if (week > totalWeeks) return totalWeeks;
        return week;
    }

    public static int getIsoDayOfWeek(Calendar cal) {
        int dow = cal.get(Calendar.DAY_OF_WEEK);
        return dow == Calendar.SUNDAY ? 7 : (dow - 1);
    }

    public static List<ClassOccurrence> getOccurrencesForDate(JSONObject root, Calendar dayCal) {
        List<ClassOccurrence> list = new ArrayList<>();
        if (root == null) return list;

        JSONArray courses = root.optJSONArray("courses");
        JSONArray timeSlots = root.optJSONArray("timeSlots");
        if (courses == null) return list;

        int totalWeeks = Math.max(1, root.optInt("totalWeeks", 20));
        Calendar semMon = parseMonday(root.optString("semesterStart", ""));
        int weekNum = computeWeekForDate(dayCal, semMon, totalWeeks);
        int targetDay = getIsoDayOfWeek(dayCal);

        for (int i = 0; i < courses.length(); i++) {
            JSONObject c = courses.optJSONObject(i);
            if (c == null) continue;
            if (c.optInt("day", 0) != targetDay) continue;

            JSONArray weeks = c.optJSONArray("weeks");
            boolean inWeek = false;
            if (weeks != null) {
                for (int w = 0; w < weeks.length(); w++) {
                    if (weeks.optInt(w, -1) == weekNum) {
                        inWeek = true;
                        break;
                    }
                }
            }
            if (!inWeek) continue;

            int sp = Math.max(1, c.optInt("startPeriod", 1));
            int ep = Math.max(sp, c.optInt("endPeriod", sp));
            String startHM = "08:00";
            String endHM = "09:40";
            if (timeSlots != null && sp - 1 < timeSlots.length()) {
                JSONObject sObj = timeSlots.optJSONObject(sp - 1);
                if (sObj != null) startHM = sObj.optString("start", startHM);
            }
            if (timeSlots != null && ep - 1 < timeSlots.length()) {
                JSONObject eObj = timeSlots.optJSONObject(ep - 1);
                if (eObj != null) endHM = eObj.optString("end", endHM);
            }

            ClassOccurrence occ = new ClassOccurrence();
            occ.name = c.optString("name", "未命名课程");
            occ.room = c.optString("room", "");
            occ.teacher = c.optString("teacher", "");
            occ.startHM = startHM;
            occ.endHM = endHM;
            occ.startPeriod = sp;
            occ.endPeriod = ep;
            occ.color = c.optString("color", "mist");
            occ.startMillis = combineDateAndHM(dayCal, startHM);
            occ.endMillis = combineDateAndHM(dayCal, endHM);
            list.add(occ);
        }

        list.sort((a, b) -> Long.compare(a.startMillis, b.startMillis));
        return list;
    }

    private static long combineDateAndHM(Calendar dayCal, String hm) {
        int h = 8, m = 0;
        if (hm != null && hm.contains(":")) {
            String[] p = hm.split(":");
            try {
                h = Integer.parseInt(p[0].trim());
                m = Integer.parseInt(p[1].trim());
            } catch (Exception ignored) {}
        }
        Calendar c = (Calendar) dayCal.clone();
        c.set(Calendar.HOUR_OF_DAY, h);
        c.set(Calendar.MINUTE, m);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    public static JSONObject loadSyncedPayload(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(ScheduleSyncPlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(ScheduleSyncPlugin.KEY_PAYLOAD, "");
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    public static void rescheduleAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        // Cancel previous alarms
        for (int req = 1000; req < 1000 + MAX_ALARMS; req++) {
            Intent intent = new Intent(ctx, ClassReminderReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                    ctx, req, intent, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }

        JSONObject root = loadSyncedPayload(ctx);
        if (root == null || !root.optBoolean("reminderEnabled", true)) {
            lastScheduledCount = 0;
            return;
        }

        int leadMinutes = Math.max(5, Math.min(60, root.optInt("reminderMinutes", 20)));
        long now = System.currentTimeMillis();
        int scheduled = 0;
        Set<String> dedupKeys = new HashSet<>();

        Calendar base = Calendar.getInstance();
        for (int dayOffset = 0; dayOffset < 7 && scheduled < MAX_ALARMS; dayOffset++) {
            Calendar day = (Calendar) base.clone();
            day.add(Calendar.DAY_OF_MONTH, dayOffset);
            List<ClassOccurrence> occs = getOccurrencesForDate(root, day);
            for (ClassOccurrence occ : occs) {
                if (scheduled >= MAX_ALARMS) break;
                long triggerAt = occ.startMillis - leadMinutes * 60_000L;
                if (triggerAt <= now + 10_000L) continue;

                String key = occ.name + "|" + triggerAt;
                if (!dedupKeys.add(key)) continue;

                Intent intent = new Intent(ctx, ClassReminderReceiver.class);
                intent.putExtra(ClassReminderReceiver.EXTRA_NOTIF_ID, 2000 + scheduled);
                intent.putExtra(ClassReminderReceiver.EXTRA_COURSE_NAME, occ.name);
                intent.putExtra(ClassReminderReceiver.EXTRA_ROOM, occ.room);
                intent.putExtra(ClassReminderReceiver.EXTRA_TIME_RANGE, occ.startHM + " - " + occ.endHM);
                intent.putExtra(ClassReminderReceiver.EXTRA_LEAD_MIN, leadMinutes);

                PendingIntent pi = PendingIntent.getBroadcast(
                        ctx,
                        1000 + scheduled,
                        intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        if (am.canScheduleExactAlarms()) {
                            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                        } else {
                            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                        }
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    }
                    scheduled++;
                } catch (Exception ignored) {}
            }
        }
        lastScheduledCount = scheduled;
    }
}
