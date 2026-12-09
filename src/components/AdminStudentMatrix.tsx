import React, { useState, useEffect } from 'react';
import { adminGetStudentsOverview, StudentDossier, CourseEnrollmentDossier } from '../api';
import { 
  Search, Filter, Clock, AlertCircle, CheckCircle, Download, User, 
  Calendar, TrendingUp, X, ChevronRight, Coins, Award, BookOpen, 
  ShieldAlert, Check, RefreshCw, FileText
} from 'lucide-react';

export default function AdminStudentMatrix() {
  const [students, setStudents] = useState<StudentDossier[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_payment' | 'completed' | 'graduate' | 'high_achiever'>('all');
  const [selectedStudent, setSelectedStudent] = useState<StudentDossier | null>(null);

  const fetchDossiers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminGetStudentsOverview();
      setStudents(res.dossiers || []);
    } catch (err: any) {
      setError(err.message || 'Failed to aggregate scholar profiles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDossiers();
  }, []);

  // Filter students based on search query and status filter selection
  const filteredStudents = students.filter(student => {
    const matchesSearch = 
      student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.email.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === 'pending_payment') {
      return student.overallStats.hasPendingPayment;
    }
    if (statusFilter === 'completed') {
      // Completed at least one course but not certified yet
      return student.enrollments.some(e => e.enrollmentStatus === 'Completed');
    }
    if (statusFilter === 'graduate') {
      return student.overallStats.overallStatus === 'Graduate';
    }
    if (statusFilter === 'high_achiever') {
      return student.overallStats.overallStatus === 'High Achiever';
    }

    return true;
  });

  return (
    <div className="space-y-6" id="admin-student-matrix-wrapper">
      {/* Search and Filters Header */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0070f3]" />
            <span>Student progress</span>
          </h2>
          <p className="text-xs text-slate-700 leading-relaxed">
            Each student's courses, payments waiting for approval, exams passed and average score. Select a student for the full record.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search student or email" aria-label="Search student or email"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 w-60 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none bg-gray-50/50"
            />
          </div>

          {/* Filter Dropdown */}
          <div className="relative">
            <select
              value={statusFilter}
              aria-label="Show students"
              onChange={(e: any) => setStatusFilter(e.target.value)}
              className="pl-3 pr-8 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none appearance-none cursor-pointer text-gray-700 font-medium"
            >
              <option value="all">All students</option>
              <option value="pending_payment">Payment waiting</option>
              <option value="completed">Passed the final exam, not yet certified</option>
              <option value="graduate">Certified</option>
              <option value="high_achiever">Average score above 85%</option>
            </select>
            <Filter className="w-3 h-3 text-gray-400 absolute right-3 top-3 pointer-events-none" />
          </div>

          {/* Refresh Tool */}
          <button
            type="button"
            onClick={fetchDossiers}
            disabled={loading}
            className="p-1.5 bg-gray-100 hover:bg-gray-250 disabled:opacity-50 text-gray-700 rounded-lg cursor-pointer transition-all border border-gray-200"
            title="Reload" aria-label="Reload the list"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Matrix Data Table */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-150 text-red-800 text-xs rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
          <span className="font-semibold leading-normal">{error}</span>
        </div>
      )}

      {loading && students.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-16 text-center space-y-3 shadow-xs">
          <div className="w-8 h-8 border-3 border-[#0070f3] border-t-transparent rounded-full animate-spin mx-auto" />
          <span className="text-xs text-slate-700 block">Loading…</span>
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-16 text-center space-y-2.5 shadow-xs">
          <User className="w-10 h-10 text-gray-300 mx-auto" />
          <h3 className="text-sm font-bold text-gray-800">No student matches</h3>
          <p className="text-xs text-slate-700 max-w-sm mx-auto leading-relaxed">
            No student matches. Clear the search or choose "All students".
          </p>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl shadow-xs overflow-hidden">
          <div role="region" aria-label="Students" tabIndex={0} className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-150 text-xs text-left" id="admin-academic-matrix-table">
              <thead>
                <tr className="bg-[#f9fafb] text-xs font-bold text-slate-700 border-b border-gray-200">
                  <th className="px-6 py-3.5">Student</th>
                  <th className="px-6 py-3.5 text-center">Courses</th>
                  <th className="px-6 py-3.5 text-center">Exams passed</th>
                  <th className="px-6 py-3.5 text-center">Average score</th>
                  <th className="px-6 py-3.5 text-center">Payment</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white" id="admin-academic-matrix-body">
                {filteredStudents.map((stud) => {
                  // Calculate average exam completion progress
                  const total = stud.enrollments.length;
                  const completed = stud.enrollments.filter(e => e.enrollmentStatus === 'Certified' || e.enrollmentStatus === 'Completed').length;
                  const percentProgress = total > 0 ? Math.round((completed / total) * 100) : 0;

                  return (
                    <tr 
                      key={stud.email} 
                      onClick={() => setSelectedStudent(stud)}
                      className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                    >
                      {/* Student Info */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center font-bold text-slate-705 text-xs font-mono">
                            {stud.name ? stud.name.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div>
                            <span className="font-bold text-gray-900 block leading-tight">{stud.name}</span>
                            <span className="text-xs text-slate-700 block select-all mt-0.5">{stud.email}</span>
                          </div>
                        </div>
                      </td>

                      {/* Registrations count */}
                      <td className="px-6 py-4 text-center font-semibold text-gray-800">
                        {stud.enrollments.length}
                      </td>

                      {/* Exams Passed */}
                      <td className="px-6 py-4 text-center">
                        <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-150">
                          {stud.overallStats.totalExamsPassed} exams
                        </span>
                      </td>

                      {/* Average Score */}
                      <td className="px-6 py-4 text-center text-xs">
                        <span className={`font-bold ${
                          stud.overallStats.averageScoreAll >= 85 ? 'text-emerald-800' :
                          stud.overallStats.averageScoreAll >= 70 ? 'text-[#0b4fa8]' :
                          stud.overallStats.averageScoreAll > 0 ? 'text-amber-800' : 'text-slate-700'
                        }`}>
                          {stud.overallStats.averageScoreAll > 0 ? `${stud.overallStats.averageScoreAll}%` : '—'}
                        </span>
                      </td>

                      {/* Payment Alerts */}
                      <td className="px-6 py-4 text-center">
                        {stud.overallStats.hasPendingPayment ? (
                          <span className="inline-flex items-center gap-1 text-red-800 bg-red-50 border border-red-200 px-2 py-0.5 rounded text-xs font-bold">
                            <ShieldAlert className="w-3 h-3 text-red-600" />
                            Waiting for approval
                          </span>
                        ) : (
                          <span className="text-slate-700 text-xs">None waiting</span>
                        )}
                      </td>

                      {/* Overall Progress & Status */}
                      <td className="px-6 py-4">
                        <div className="space-y-1.5 max-w-[150px]">
                          <div className="flex justify-between items-center text-xs">
                            <span className={`font-bold ${
                              stud.overallStats.overallStatus === 'Graduate' ? 'text-indigo-800' :
                              stud.overallStats.overallStatus === 'High Achiever' ? 'text-emerald-800' :
                              stud.overallStats.overallStatus === 'Active Student' ? 'text-[#0b4fa8]' : 'text-slate-700'
                            }`}>
                              {stud.overallStats.overallStatus}
                            </span>
                            <span className="text-slate-700">{percentProgress}%</span>
                          </div>
                          {/* Progress Line */}
                          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden border border-gray-150">
                            <div 
                              className={`h-full rounded-full transition-all duration-500 ${
                                stud.overallStats.overallStatus === 'Graduate' ? 'bg-indigo-600' :
                                stud.overallStats.overallStatus === 'High Achiever' ? 'bg-emerald-500' :
                                'bg-[#0070f3]'
                              }`}
                              style={{ width: `${percentProgress}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Chevron Action */}
                      <td className="px-6 py-4 text-center">
                        <button type="button" onClick={() => setSelectedStudent(stud)} aria-label={`Open the record of ${stud.name}`} className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#163d63] hover:underline">
                          <span>Open</span>
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETAIL SLIDE-OVER MODAL LAYER */}
      {selectedStudent && (
        <div 
          className="fixed inset-0 bg-black/60 z-[100] backdrop-blur-xs flex justify-end transition-opacity duration-300 animate-fade-in"
          role="dialog" aria-modal="true" aria-labelledby="student-record-title"
          onKeyDown={(e) => { if (e.key === 'Escape') setSelectedStudent(null); }}
          onClick={() => setSelectedStudent(null)}
          id="student-academic-slide-over"
        >
          <div 
            className="w-full max-w-2xl bg-white h-screen shadow-2xl flex flex-col relative overflow-hidden animate-slide-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Block */}
            <div className="p-6 border-b border-gray-150 bg-[#f9fafb] flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-extrabold shadow-md">
                  {selectedStudent.name ? selectedStudent.name.charAt(0).toUpperCase() : 'U'}
                </div>
                <div>
                  <span className="text-xs font-bold text-[#0b4fa8] block">Student record</span>
                  <h2 id="student-record-title" className="text-base font-black text-gray-900">{selectedStudent.name}</h2>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-700">
                    <span className="select-all">{selectedStudent.email}</span>
                    <span>•</span>
                    <span className="flex items-center gap-0.5">
                      <Calendar className="w-3 h-3" />
                      Joined {new Date(selectedStudent.joinedDate).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>

              <button 
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1 text-slate-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg cursor-pointer transition-all"
                id="close-slideover-btn"
                autoFocus
                aria-label="Close the record"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Container */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              
              {/* Highlight Aggregations Row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-0.5">
                  <span className="text-xs font-bold text-slate-700 block">Enrolled in</span>
                  <div className="flex items-center gap-1.5 font-sans">
                    <BookOpen className="w-4 h-4 text-blue-800" />
                    <span className="text-base font-black text-gray-950">{selectedStudent.overallStats.totalEnrollments} {selectedStudent.overallStats.totalEnrollments === 1 ? 'course' : 'courses'}</span>
                  </div>
                </div>

                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-0.5">
                  <span className="text-xs font-bold text-slate-700 block">Average score</span>
                  <div className="flex items-center gap-1.5 font-sans">
                    <TrendingUp className="w-4 h-4 text-emerald-800" />
                    <span className="text-base font-black text-emerald-700">
                      {selectedStudent.overallStats.averageScoreAll > 0 ? `${selectedStudent.overallStats.averageScoreAll}%` : 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-0.5">
                  <span className="text-xs font-bold text-slate-700 block">Status</span>
                  <div className="flex items-center gap-1.5 font-sans">
                    <Award className="w-4 h-4 text-indigo-800" />
                    <span className="text-xs font-bold text-indigo-700">
                      {selectedStudent.overallStats.overallStatus}
                    </span>
                  </div>
                </div>
              </div>

              {/* Visually Break Down Enrolled Courses */}
              <div className="space-y-4">
                <div className="border-b border-gray-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-700">Courses</h3>
                </div>

                {selectedStudent.enrollments.length === 0 ? (
                  <div className="py-8 bg-gray-50 rounded-xl text-center border border-dashed border-gray-200 text-slate-700 text-xs">
                    This user is not enrolled in any professional certificate courses.
                  </div>
                ) : (
                  selectedStudent.enrollments.map((enr) => {
                    const statusColors = {
                      'Pending Verification': 'bg-amber-50 text-amber-700 border-amber-200',
                      'Active': 'bg-blue-50 text-blue-700 border-blue-200',
                      'Completed': 'bg-teal-50 text-teal-700 border-teal-200',
                      'Certified': 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    };

                    return (
                      <div key={enr.courseId} className="border border-gray-250 rounded-xl p-4 space-y-4.5 bg-white shadow-3xs" id={`detail-course-${enr.courseId}`}>
                        {/* Course Name Header and Status Badges */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-gray-50 pb-3">
                          <div className="space-y-0.5">
                            <span className="text-xs text-slate-700">Course</span>
                            <h4 className="text-xs font-black text-gray-901 leading-snug">{enr.courseTitle}</h4>
                            <span className="text-xs text-slate-700 block">Enrolled on {new Date(enr.enrolledAt).toLocaleDateString()}</span>
                          </div>
                          
                          <div className="flex items-center gap-1.5 self-start sm:self-auto">
                            <span className={`px-2 py-0.5 rounded text-xs font-bold border ${statusColors[enr.enrollmentStatus]}`}>
                              {enr.enrollmentStatus}
                            </span>
                          </div>
                        </div>

                        {/* Payment Status details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50/70 p-3 rounded-lg border border-slate-100">
                          <div>
                            <span className="text-xs text-slate-700 block">Payment</span>
                            <div className="flex items-center gap-1.5 mt-1">
                              {enr.paymentStatus === 'completed' ? (
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-800" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-amber-800" />
                              )}
                              <span className="font-bold text-gray-800 text-xs">
                                {enr.paymentStatus !== 'completed' ? 'Waiting for approval' : /^manual/i.test(enr.paymentMethod || '') ? 'Payment confirmed' : 'No payment waiting'}
                              </span>
                            </div>
                            {/^manual/i.test(enr.paymentMethod || '') && <span className="text-xs text-slate-700 block mt-0.5">Manual payment</span>}
                          </div>

                          <div>
                            <span className="text-xs text-slate-700 block">Payment reference</span>
                            <div className="mt-1 font-bold text-gray-800 text-xs break-all select-all">
                              {enr.paymentReference ? (
                                <span className="bg-white border px-1.5 py-0.5 rounded border-gray-200">
                                  {enr.paymentReference}
                                </span>
                              ) : (
                                <span className="text-slate-700 italic font-sans font-normal">No reference logged</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Exam Timeline Attempts list */}
                        <div className="space-y-2">
                          <span className="text-xs text-slate-700 block font-bold">Exam attempts</span>
                          {enr.attempts.length === 0 ? (
                            <div className="py-4 text-center text-slate-700 text-xs bg-gray-50/50 rounded-lg border border-dashed border-gray-150">
                              No exam attempted yet in this course.
                            </div>
                          ) : (
                            <div className="relative pl-4 border-l-2 border-slate-200 space-y-3 pt-1">
                              {enr.attempts.map((att: any, attIdx: number) => (
                                <div key={att.id || attIdx} className="relative" id={`attempt-dossier-${att.id}`}>
                                  {/* Milestone Icon dot */}
                                  <div className={`absolute -left-[21px] top-1 w-2 h-2 rounded-full border-2 ${
                                    att.passed ? 'bg-emerald-500 border-white' : 'bg-rose-500 border-white'
                                  }`} />
                                  <div className="text-xs leading-relaxed">
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="font-extrabold text-slate-800">{att.title}</span>
                                      <span className="text-xs text-gray-450">
                                        {new Date(att.date).toLocaleDateString()}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-gray-450 mt-0.5">
                                      <span className={`font-bold ${att.passed ? 'text-emerald-700 bg-emerald-50 px-1 rounded' : 'text-rose-700 bg-rose-50 px-1 rounded'}`}>
                                        Score: {att.score}% ({att.passed ? 'Passed' : att.late ? 'Handed in after the time limit' : 'Failed'})
                                      </span>
                                      <span>•</span>
                                      <span className="capitalize text-xs text-slate-400">{att.type} assessment</span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Final LifeCycle Milestone Stamps */}
                        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-gray-100 text-[11.5px]">
                          {/* Final Exam Passed Stamp */}
                          <div className="space-y-1">
                            <span className="text-xs text-slate-700 block">Final exam</span>
                            {enr.courseCompletedAt || enr.finalExamStatus === 'Passed' ? (
                              <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                                <span>Passed</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-slate-700 italic text-xs">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Not passed yet</span>
                              </div>
                            )}
                          </div>

                          {/* Certificate download stamp */}
                          <div className="space-y-1">
                            <span className="text-xs text-slate-700 block">Certificate</span>
                            {enr.certificateDownloadedAt ? (
                              <div className="flex items-center gap-1.5 text-indigo-800 font-bold text-xs">
                                <Download className="w-3.5 h-3.5 text-indigo-800 shrink-0" />
                                <span>Downloaded</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-slate-700 italic text-xs">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>Not downloaded yet</span>
                              </div>
                            )}
                          </div>
                        </div>

                      </div>
                    );
                  })
                )}

              </div>
            </div>

            {/* Footer buttons */}
            <div className="p-4 bg-[#f9fafb] border-t border-gray-150 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-2 bg-gray-900 border border-transparent hover:bg-black font-semibold text-xs text-white rounded-xl shadow-xs cursor-pointer select-none text-center"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
