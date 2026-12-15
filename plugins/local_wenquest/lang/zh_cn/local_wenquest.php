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

$string['pluginname'] = '问渠服务';
$string['privacy:metadata'] = '问渠服务插件只在已完成的课程等待发往质量 ERP 时保存个人数据。';
$string['privacy:metadata:trainq'] = '已完成、等待作为培训记录发给本人所在企业质量 ERP 的课程（只在企业接了质量 ERP 时）。';
$string['privacy:metadata:trainq:userid'] = '完成课程的人。';
$string['privacy:metadata:trainq:courseid'] = '课程。';
$string['privacy:metadata:trainq:timecompleted'] = '完成时间。';
$string['privacy:metadata:qualityerp'] = '本人所在企业的质量 ERP 收到每门完成课程的培训记录（由企业接入；每条都要那边的人确认）。';
$string['privacy:metadata:qualityerp:email'] = '登录邮箱，用来对上员工。';
$string['privacy:metadata:qualityerp:fullname'] = '姓名。';
$string['privacy:metadata:qualityerp:course'] = '课程名称和短名。';
$string['privacy:metadata:qualityerp:timecompleted'] = '完成日期。';
$string['privacy:metadata:qualityerp:grade'] = '课程总评（有才发）。';
$string['emptycourse'] = '课程至少需要一个章节。';
$string['sectionnotempty'] = '这一章里还有内容，请先移走或一并删除。';
$string['wenquest:manageaccounts'] = '管理问渠账号（注册、教师审核）';
$string['usersuspended'] = '这个账号已停用。';
$string['emailexists'] = '这个邮箱已经注册过了。';

$string['coursevisible'] = '请先下架这门课（对学生隐藏），再删除。';
$string['nobin'] = '回收站里没有找到这门课。';
$string['restorefailed'] = '课程没能恢复。';
$string['backupfailed'] = '备份没能做成。';
