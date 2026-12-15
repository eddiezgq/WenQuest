<?php
// This file is part of WenQuest - https://wenquestrobotics.com
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_wenquest\privacy;

use core_privacy\local\metadata\collection;
use core_privacy\local\request\approved_contextlist;
use core_privacy\local\request\approved_userlist;
use core_privacy\local\request\contextlist;
use core_privacy\local\request\userlist;
use core_privacy\local\request\writer;

/**
 * Privacy provider.
 *
 * Round 191: a completed course is noted in local_wenquest_trainq until the WenQuest gateway has taken it, to send
 * it as a training record to the quality ERP of the person's company (only when one is connected).
 *
 * @package    local_wenquest
 * @copyright  2026 Guoqing Zhang
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class provider implements
    \core_privacy\local\metadata\provider,
    \core_privacy\local\request\core_userlist_provider,
    \core_privacy\local\request\plugin\provider {

    /**
     * What is stored and where it goes.
     *
     * @param collection $collection
     * @return collection
     */
    public static function get_metadata(collection $collection): collection {
        $collection->add_database_table('local_wenquest_trainq', [
            'userid' => 'privacy:metadata:trainq:userid',
            'courseid' => 'privacy:metadata:trainq:courseid',
            'timecompleted' => 'privacy:metadata:trainq:timecompleted',
        ], 'privacy:metadata:trainq');
        $collection->add_external_location_link('qualityerp', [
            'email' => 'privacy:metadata:qualityerp:email',
            'fullname' => 'privacy:metadata:qualityerp:fullname',
            'course' => 'privacy:metadata:qualityerp:course',
            'timecompleted' => 'privacy:metadata:qualityerp:timecompleted',
            'grade' => 'privacy:metadata:qualityerp:grade',
        ], 'privacy:metadata:qualityerp');
        return $collection;
    }

    /**
     * Courses where the person has a note waiting.
     *
     * @param int $userid
     * @return contextlist
     */
    public static function get_contexts_for_userid(int $userid): contextlist {
        $list = new contextlist();
        $list->add_from_sql('SELECT ctx.id FROM {local_wenquest_trainq} q
                               JOIN {context} ctx ON ctx.instanceid = q.courseid AND ctx.contextlevel = :lvl
                              WHERE q.userid = :uid', ['lvl' => CONTEXT_COURSE, 'uid' => $userid]);
        return $list;
    }

    /**
     * People with a note waiting in a course.
     *
     * @param userlist $userlist
     */
    public static function get_users_in_context(userlist $userlist): void {
        $ctx = $userlist->get_context();
        if ($ctx->contextlevel != CONTEXT_COURSE) {
            return;
        }
        $userlist->add_from_sql('userid', 'SELECT userid FROM {local_wenquest_trainq} WHERE courseid = :cid',
            ['cid' => $ctx->instanceid]);
    }

    /**
     * Export the notes.
     *
     * @param approved_contextlist $contextlist
     */
    public static function export_user_data(approved_contextlist $contextlist): void {
        global $DB;
        $uid = $contextlist->get_user()->id;
        foreach ($contextlist->get_contexts() as $ctx) {
            if ($ctx->contextlevel != CONTEXT_COURSE) {
                continue;
            }
            $rows = $DB->get_records('local_wenquest_trainq', ['userid' => $uid, 'courseid' => $ctx->instanceid]);
            if ($rows) {
                writer::with_context($ctx)->export_data([get_string('privacy:metadata:trainq', 'local_wenquest')],
                    (object) ['waiting' => array_values(array_map(fn($r) => [
                        'timecompleted' => \core_privacy\local\request\transform::datetime($r->timecompleted),
                    ], $rows))]);
            }
        }
    }

    /**
     * Delete all notes of a course.
     *
     * @param \context $context
     */
    public static function delete_data_for_all_users_in_context(\context $context): void {
        global $DB;
        if ($context->contextlevel == CONTEXT_COURSE) {
            $DB->delete_records('local_wenquest_trainq', ['courseid' => $context->instanceid]);
        }
    }

    /**
     * Delete one person's notes.
     *
     * @param approved_contextlist $contextlist
     */
    public static function delete_data_for_user(approved_contextlist $contextlist): void {
        global $DB;
        $uid = $contextlist->get_user()->id;
        foreach ($contextlist->get_contexts() as $ctx) {
            if ($ctx->contextlevel == CONTEXT_COURSE) {
                $DB->delete_records('local_wenquest_trainq', ['userid' => $uid, 'courseid' => $ctx->instanceid]);
            }
        }
    }

    /**
     * Delete some people's notes in a course.
     *
     * @param approved_userlist $userlist
     */
    public static function delete_data_for_users(approved_userlist $userlist): void {
        global $DB;
        $ctx = $userlist->get_context();
        if ($ctx->contextlevel != CONTEXT_COURSE) {
            return;
        }
        foreach ($userlist->get_userids() as $uid) {
            $DB->delete_records('local_wenquest_trainq', ['userid' => $uid, 'courseid' => $ctx->instanceid]);
        }
    }
}
