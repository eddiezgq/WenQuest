<?php
// This file is part of WenQuest - https://wenquestrobotics.com
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_wenquest;

/**
 * Event observers.
 *
 * Round 191: when someone finishes a course, the completion is noted in local_wenquest_trainq so the gateway can send
 * it to the company's quality ERP as a training record. Nothing is noted unless the gateway has switched
 * training_sync on (it does so while at least one quality ERP is connected). The gateway fetches the notes and
 * acknowledges each one after it has stored it; one completion record is noted only once.
 *
 * @package    local_wenquest
 * @copyright  2026 Guoqing Zhang
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class observer {
    /**
     * A course was completed.
     *
     * @param \core\event\course_completed $event
     */
    public static function course_completed(\core\event\course_completed $event): void {
        global $DB;
        if (!get_config('local_wenquest', 'training_sync')) {
            return;
        }
        $completionid = (int) $event->objectid;
        if ($DB->record_exists('local_wenquest_trainq', ['completionid' => $completionid])) {
            return;
        }
        $done = (int) $DB->get_field('course_completions', 'timecompleted', ['id' => $completionid]);
        $DB->insert_record('local_wenquest_trainq', (object) [
            'completionid' => $completionid,
            'userid' => (int) $event->relateduserid,
            'courseid' => (int) $event->courseid,
            'timecompleted' => $done ?: (int) $event->timecreated,
            'timecreated' => time(),
        ]);
    }
}
