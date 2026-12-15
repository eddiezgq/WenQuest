<?php
// This file is part of WenQuest - https://wenquestrobotics.com
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Strings.
 *
 * @package    local_wenquest
 * @copyright  2026 Guoqing Zhang
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$string['pluginname'] = 'WenQuest services';
$string['privacy:metadata'] = 'The WenQuest services plugin stores personal data only while a completed course waits to be sent to a quality ERP.';
$string['privacy:metadata:trainq'] = 'Completed courses waiting to be sent as training records to the quality ERP of the person\'s company (only while one is connected).';
$string['privacy:metadata:trainq:userid'] = 'The person who completed the course.';
$string['privacy:metadata:trainq:courseid'] = 'The course.';
$string['privacy:metadata:trainq:timecompleted'] = 'When the course was completed.';
$string['privacy:metadata:qualityerp'] = 'The quality ERP of the person\'s company receives a training record for each completed course (the company connects it; a person there must accept each record).';
$string['privacy:metadata:qualityerp:email'] = 'Login email, to match the employee.';
$string['privacy:metadata:qualityerp:fullname'] = 'Full name.';
$string['privacy:metadata:qualityerp:course'] = 'Course name and short name.';
$string['privacy:metadata:qualityerp:timecompleted'] = 'Date of completion.';
$string['privacy:metadata:qualityerp:grade'] = 'Course total, if there is one.';
$string['emptycourse'] = 'A course needs at least one section.';
$string['sectionnotempty'] = 'This section still has activities; delete them too or move them first.';
$string['wenquest:manageaccounts'] = 'Manage WenQuest accounts (sign-up, teacher approval)';
$string['usersuspended'] = 'This account is suspended.';
$string['emailexists'] = 'An account with this email already exists.';

$string['coursevisible'] = 'Take the course down (hide it from students) before deleting it.';
$string['nobin'] = 'The recycle bin did not keep this course.';
$string['restorefailed'] = 'The course could not be restored.';
$string['backupfailed'] = 'The backup could not be made.';
