import Foundation
import Capacitor
import UserNotifications

@objc(ScheduleSyncPlugin)
public class ScheduleSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScheduleSyncPlugin"
    public let jsName = "ScheduleSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "syncSchedule", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestNotificationPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendTestReminder", returnType: CAPPluginReturnPromise)
    ]

    @objc func requestNotificationPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            call.resolve(["granted": granted])
        }
    }

    @objc func sendTestReminder(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? "高等数学(上)"
        let room = call.getString("room") ?? "南区 教学楼 212"
        let timeRange = call.getString("timeRange") ?? "08:00 - 09:40"
        let minutes = call.getInt("minutes") ?? 20

        let content = UNMutableNotificationContent()
        content.title = "还有 \(minutes) 分钟上课 · \(name)"
        content.body = "地点：\(room)  |  时间：\(timeRange)"
        content.sound = .default

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)
        let req = UNNotificationRequest(identifier: "classflow_test_\(Date().timeIntervalSince1970)", content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(req) { _ in
            call.resolve(["ok": true])
        }
    }

    @objc func syncSchedule(_ call: CAPPluginCall) {
        let payload = call.getString("payload") ?? ""
        UserDefaults.standard.set(payload, forKey: "classflow_schedule_payload")
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()

        guard let data = payload.data(using: .utf8),
              let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              (root["reminderEnabled"] as? Bool) ?? true,
              let courses = root["courses"] as? [[String: Any]] else {
            call.resolve(["ok": true, "scheduledCount": 0])
            return
        }

        let leadMinutes = max(5, min(60, (root["reminderMinutes"] as? Int) ?? 20))
        let timeSlots = root["timeSlots"] as? [[String: Any]] ?? []
        var scheduled = 0

        for (idx, c) in courses.prefix(40).enumerated() {
            guard let name = c["name"] as? String,
                  let day = c["day"] as? Int else { continue }
            let sp = max(1, (c["startPeriod"] as? Int) ?? 1)
            let ep = max(sp, (c["endPeriod"] as? Int) ?? sp)
            let startHM = (sp - 1 < timeSlots.count ? timeSlots[sp - 1]["start"] as? String : nil) ?? "08:00"
            let endHM = (ep - 1 < timeSlots.count ? timeSlots[ep - 1]["end"] as? String : nil) ?? "09:40"
            let room = (c["room"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
            let loc = (room?.isEmpty == false) ? room! : "待定教室"

            let parts = startHM.split(separator: ":").compactMap { Int($0) }
            guard parts.count == 2 else { continue }
            var totalMin = parts[0] * 60 + parts[1] - leadMinutes
            var appleWeekday = (day == 7) ? 1 : (day + 1) // 1=Sun, 2=Mon..7=Sat
            if totalMin < 0 {
                totalMin += 1440
                appleWeekday = appleWeekday == 1 ? 7 : appleWeekday - 1
            }

            var dc = DateComponents()
            dc.weekday = appleWeekday
            dc.hour = totalMin / 60
            dc.minute = totalMin % 60

            let content = UNMutableNotificationContent()
            content.title = "还有 \(leadMinutes) 分钟上课 · \(name)"
            content.body = "地点：\(loc)  |  时间：\(startHM) - \(endHM)"
            content.sound = .default

            let trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: true)
            let req = UNNotificationRequest(identifier: "classflow_course_\(idx)", content: content, trigger: trigger)
            UNUserNotificationCenter.current().add(req, withCompletionHandler: nil)
            scheduled += 1
        }
        call.resolve(["ok": true, "scheduledCount": scheduled])
    }
}
