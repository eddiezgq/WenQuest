<?php
// This file is part of WenQuest - https://wenquestrobotics.com
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_wenquest\external;

use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;

/**
 * Completed courses for the quality ERP (round 191).
 *
 * The observer notes each completion in local_wenquest_trainq. The gateway (wqservice account) fetches the notes,
 * stores them in its own send queue and acknowledges them, which removes them here. Only what the training record
 * needs leaves Moodle: login email, full name, course name and short name, the time of completion and the course
 * total if there is one.
 *
 * @package    local_wenquest
 * @copyright  2026 Guoqing Zhang
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class training extends external_api {
    /**
     * Check the caller is the gateway's service account (or an administrator).
     */
    private static function guard(): void {
        $context = \context_system::instance();
        self::validate_context($context);
        require_capability('local/wenquest:manageaccounts', $context);
    }

    /**
     * Parameters of pending.
     *
     * @return external_function_parameters
     */
    public static function pending_parameters(): external_function_parameters {
        return new external_function_parameters([
            'limit' => new external_value(PARAM_INT, 'At most this many', VALUE_DEFAULT, 200),
        ]);
    }

    /**
     * The completions not yet acknowledged, oldest first.
     *
     * @param int $limit
     * @return array
     */
    public static function pending(int $limit = 200): array {
        global $DB, $CFG;
        ['limit' => $limit] = self::validate_parameters(self::pending_parameters(), ['limit' => $limit]);
        self::guard();
        require_once($CFG->libdir . '/gradelib.php');
        require_once($CFG->dirroot . '/grade/querylib.php');
        $limit = max(1, min(500, $limit));
        $out = [];
        foreach ($DB->get_records('local_wenquest_trainq', null, 'id', '*', 0, $limit) as $q) {
            $user = $DB->get_record('user', ['id' => $q->userid, 'deleted' => 0]);
            $course = $DB->get_record('course', ['id' => $q->courseid]);
            if (!$user || !$course) {
                // The person or the course is gone: nothing to send.
                $DB->delete_records('local_wenquest_trainq', ['id' => $q->id]);
                continue;
            }
            $ctx = \context_course::instance($course->id);
            $grade = '';
            $g = grade_get_course_grades($course->id, $user->id);
            $ug = $g->grades[$user->id] ?? null;
            if ($ug && $ug->grade !== null && (float) $g->grademax > (float) $g->grademin) {
                // As a percentage of the course total's range (the quality ERP takes a number, e.g. 92).
                $pct = ((float) $ug->grade - (float) $g->grademin) * 100 / ((float) $g->grademax - (float) $g->grademin);
                $grade = (string) round($pct, 1);
            }
            $out[] = [
                'id' => (int) $q->id,
                'completionid' => (int) $q->completionid,
                'email' => $user->email,
                'fullname' => fullname($user),
                'course' => format_string($course->fullname, true, ['context' => $ctx, 'escape' => false]),
                'shortname' => format_string($course->shortname, true, ['context' => $ctx, 'escape' => false]),
                'timecompleted' => (int) $q->timecompleted,
                'grade' => $grade,
            ];
        }
        return ['items' => $out];
    }

    /**
     * Result of pending.
     *
     * @return external_single_structure
     */
    public static function pending_returns(): external_single_structure {
        return new external_single_structure([
            'items' => new external_multiple_structure(new external_single_structure([
                'id' => new external_value(PARAM_INT, 'Note id (for ack)'),
                'completionid' => new external_value(PARAM_INT, 'course_completions id: one record is sent once'),
                'email' => new external_value(PARAM_RAW, 'Login email'),
                'fullname' => new external_value(PARAM_RAW, 'Full name'),
                'course' => new external_value(PARAM_RAW, 'Course full name'),
                'shortname' => new external_value(PARAM_RAW, 'Course short name'),
                'timecompleted' => new external_value(PARAM_INT, 'When the course was completed'),
                'grade' => new external_value(PARAM_RAW, 'Course total as a percentage, empty if none'),
            ])),
        ]);
    }

    /**
     * Parameters of ack.
     *
     * @return external_function_parameters
     */
    public static function ack_parameters(): external_function_parameters {
        return new external_function_parameters([
            'ids' => new external_multiple_structure(new external_value(PARAM_INT, 'Note id')),
        ]);
    }

    /**
     * Forget notes the gateway has stored.
     *
     * @param array $ids
     * @return array
     */
    public static function ack(array $ids): array {
        global $DB;
        ['ids' => $ids] = self::validate_parameters(self::ack_parameters(), ['ids' => $ids]);
        self::guard();
        $n = 0;
        foreach (array_unique(array_map('intval', $ids)) as $id) {
            if ($DB->record_exists('local_wenquest_trainq', ['id' => $id])) {
                $DB->delete_records('local_wenquest_trainq', ['id' => $id]);
                $n++;
            }
        }
        return ['removed' => $n];
    }

    /**
     * Result of ack.
     *
     * @return external_single_structure
     */
    public static function ack_returns(): external_single_structure {
        return new external_single_structure([
            'removed' => new external_value(PARAM_INT, 'How many notes were removed'),
        ]);
    }

    /**
     * Parameters of sync.
     *
     * @return external_function_parameters
     */
    public static function sync_parameters(): external_function_parameters {
        return new external_function_parameters([
            'enabled' => new external_value(PARAM_BOOL, 'Note completed courses from now on'),
        ]);
    }

    /**
     * Switch noting on or off. Switching off also forgets what is still waiting.
     *
     * @param bool $enabled
     * @return array
     */
    public static function sync(bool $enabled): array {
        global $DB;
        ['enabled' => $enabled] = self::validate_parameters(self::sync_parameters(), ['enabled' => $enabled]);
        self::guard();
        set_config('training_sync', $enabled ? 1 : 0, 'local_wenquest');
        if (!$enabled) {
            $DB->delete_records('local_wenquest_trainq');
        }
        return ['enabled' => (bool) $enabled];
    }

    /**
     * Result of sync.
     *
     * @return external_single_structure
     */
    public static function sync_returns(): external_single_structure {
        return new external_single_structure([
            'enabled' => new external_value(PARAM_BOOL, 'Now on'),
        ]);
    }
}
