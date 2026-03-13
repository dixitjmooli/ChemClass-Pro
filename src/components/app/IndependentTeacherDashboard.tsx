'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore, useAppStore } from '@/lib/store';
import { 
  subscribeToAllStudents,
  subscribeToAllProgress,
  subscribeToTests,
  subscribeToTestMarks,
  subscribeToAllDisciplineStars,
  updateProgressItem,
  enterTestMarks,
  createTest,
  deleteTest,
  updateDisciplineStars,
  getSubjects,
  subscribeToCustomSubjectsForTeacher,
  Subject,
  CustomSubject,
  updateUserPassword
} from '@/lib/firebase-service';
import { SyllabusManager } from '@/components/app/SyllabusManager';
import { TeacherSyllabusProgress } from '@/components/app/TeacherSyllabusProgress';
import { IndependentTeacherClassSelector } from '@/components/app/IndependentTeacherClassSelector';
import { AnnouncementsManager } from '@/components/app/AnnouncementsManager';
import { ClassAnalytics } from '@/components/app/ClassAnalytics';
import { FeeCollection } from '@/components/app/FeeCollection';
import { 
  TrendingUp, BarChart3, FileText, Star, ArrowLeft, Loader2, User, Trash2, 
  ClipboardList, DollarSign, Home, MoreHorizontal
} from 'lucide-react';
import {
  Users,
  GraduationCap,
  BookOpen,
  Plus,
  Copy,
  Check,
  KeyRound,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { 
  WhatsAppDropdown
} from '@/components/app/WhatsAppMessaging';

// Interface for selected class-subject
interface ClassSubjectSelection {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
}

export function IndependentTeacherDashboard() {
  const { user } = useAuthStore();
  const { 
    allStudents, 
    allProgress, 
    allTests, 
    allTestMarks,
    allDisciplineStars,
    setAllStudents, 
    setAllProgress,
    setAllTests,
    setAllTestMarks,
    setAllDisciplineStars,
    teacherSelectedAssignment,
    setTeacherSelectedAssignment
  } = useAppStore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'myProgress' | 'syllabus' | 'studentProgress' | 'tests' | 'discipline' | 'classes' | 'subjects' | 'students' | 'homework'>('overview');
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  
  // Subjects with chapters for syllabus progress tracking
  const [predefinedSubjects, setPredefinedSubjects] = useState<Subject[]>([]);
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  
  // Selected class/subject for managing students (from class selector)
  const [selectedClass, setSelectedClass] = useState<ClassSubjectSelection | null>(null);
  
  // New test form
  const [newTestName, setNewTestName] = useState('');
  const [newTestMaxMarks, setNewTestMaxMarks] = useState('');
  const [newTestChapterId, setNewTestChapterId] = useState('');
  
  // Password change dialog state
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<{ id: string; name: string; username: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Classes and subjects from user document
  const classes = user?.classes || [];
  const subjects = user?.subjects || [];
  
  // Use selected class/subject or fallback to local state
  const selectedClassId = selectedClass?.classId || null;
  const selectedSubjectId = selectedClass?.subjectId || null;
  
  // Determine which subjects to use for progress tracking
  const usePredefined = user?.usePredefinedSyllabus ?? false;
  const subjectsForProgress = usePredefined 
    ? predefinedSubjects 
    : customSubjects;

  // Handle class selection from selector
  const handleClassSelect = (assignment: ClassSubjectSelection) => {
    setSelectedClass(assignment);
    setActiveTab('overview');
  };

  // Handle going back to selector
  const handleBackToSelector = () => {
    setSelectedClass(null);
  };

  useEffect(() => {
    if (user?.id) {
      const unsubStudents = subscribeToAllStudents((students) => {
        setAllStudents(students.filter(s => s.independentTeacherId === user.id));
      });
      
      const unsubProgress = subscribeToAllProgress((progress) => {
        setAllProgress(progress);
      });
      
      const unsubTests = subscribeToTests((tests) => {
        setAllTests(tests);
      });
      
      const unsubTestMarks = subscribeToTestMarks((marks) => {
        setAllTestMarks(marks);
      });
      
      const unsubDiscipline = subscribeToAllDisciplineStars((stars) => {
        setAllDisciplineStars(stars);
      });

      return () => {
        unsubStudents();
        unsubProgress();
        unsubTests();
        unsubTestMarks();
        unsubDiscipline();
      };
    }
  }, [user?.id]);

  // Load subjects with chapters for progress tracking
  useEffect(() => {
    if (!user?.id) return;
    
    let unsubCustom: (() => void) | undefined;
    
    const loadSubjects = async () => {
      setLoadingSubjects(true);
      try {
        // Load predefined subjects
        const predefined = await getSubjects(null);
        setPredefinedSubjects(predefined);
        
        // Subscribe to custom subjects
        unsubCustom = subscribeToCustomSubjectsForTeacher(user.id, (subjects) => {
          setCustomSubjects(subjects);
        });
      } catch (error) {
        console.error('Error loading subjects:', error);
      } finally {
        setLoadingSubjects(false);
      }
    };
    
    loadSubjects();
    
    return () => {
      if (unsubCustom) unsubCustom();
    };
  }, [user?.id]);

  const copyReferralCode = () => {
    if (user?.referralCode) {
      navigator.clipboard.writeText(user.referralCode);
      setCopied(true);
      toast({ title: 'Copied!', description: 'Referral code copied to clipboard' });
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Get students for selected class - check both direct classId and enrollments
  const classStudents = selectedClassId 
    ? allStudents.filter(s => {
        // Check direct classId match
        if (s.classId === selectedClassId) return true;
        // Check if student has enrollment for this class
        if (s.enrollments && s.enrollments.some(e => e.classId === selectedClassId)) return true;
        return false;
      })
    : allStudents;

  // Get progress for a student
  const getStudentProgress = (studentId: string) => {
    return allProgress.find(p => p.userId === studentId && p.subjectId === selectedSubjectId);
  };

  // Calculate progress percentage - use overallProgress which is correctly calculated
  // based on total topics in syllabus (not just started topics)
  const getProgressPercentage = (progress: { overallProgress?: number; items?: { lectureCompleted: boolean; ncertCompleted: boolean; level1Completed: boolean; level2Completed: boolean; notesCompleted: boolean }[]; totalTopicsCount?: number } | undefined) => {
    if (!progress) return 0;
    
    // Use overallProgress directly if available (correctly calculated with total syllabus topics)
    if (progress.overallProgress !== undefined && progress.overallProgress !== null) {
      return Math.round(progress.overallProgress);
    }
    
    // Fallback: Calculate from items if overallProgress not available
    if (!progress.items || progress.items.length === 0) return 0;
    
    // If we have totalTopicsCount, use it for accurate calculation
    const totalTopics = progress.totalTopicsCount || progress.items.length;
    let totalProgress = 0;
    progress.items.forEach(item => {
      const completed = [
        item.lectureCompleted,
        item.ncertCompleted,
        item.level1Completed,
        item.level2Completed,
        item.notesCompleted,
      ].filter(Boolean).length;
      totalProgress += (completed / 5) * 100;
    });
    
    return Math.round(totalProgress / totalTopics);
  };

  // Get tests for selected subject
  const subjectTests = selectedSubjectId 
    ? allTests.filter(t => t.subjectId === selectedSubjectId)
    : [];

  // Handle progress update
  const handleProgressUpdate = async (studentId: string, topicId: string, field: string, value: boolean) => {
    if (!selectedSubjectId) return;
    try {
      await updateProgressItem(studentId, selectedSubjectId, topicId, field as any, value);
      toast({ title: 'Updated', description: 'Progress updated successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  // Handle add test
  const handleAddTest = async () => {
    if (!selectedSubjectId || !newTestName || !newTestMaxMarks || !newTestChapterId) {
      toast({ title: 'Error', description: 'Fill all test details', variant: 'destructive' });
      return;
    }
    setIsLoading(true);
    try {
      await createTest(newTestChapterId, selectedSubjectId, newTestName, parseInt(newTestMaxMarks));
      toast({ title: 'Test Created', description: `${newTestName} has been added` });
      setNewTestName('');
      setNewTestMaxMarks('');
      setNewTestChapterId('');
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  // Handle delete test
  const handleDeleteTest = async (testId: string) => {
    try {
      await deleteTest(testId);
      toast({ title: 'Test Deleted', description: 'Test has been removed' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  // Handle enter marks
  const handleEnterMarks = async (testId: string, studentId: string, chapterId: string, marks: number, maxMarks: number) => {
    if (!selectedSubjectId) return;
    try {
      await enterTestMarks(testId, studentId, chapterId, selectedSubjectId, marks, maxMarks);
      toast({ title: 'Marks Saved', description: 'Student marks have been recorded' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  // Handle discipline update
  const handleDisciplineUpdate = async (studentId: string, change: number, reason: string) => {
    try {
      await updateDisciplineStars(studentId, change, reason);
      toast({ title: 'Stars Updated', description: `${change > 0 ? '+' : ''}${change} stars ${reason}` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  // Handle password change for student
  const handleOpenPasswordDialog = (student: { id: string; name: string; username: string }) => {
    setSelectedStudent(student);
    setNewPassword('');
    setShowPasswordDialog(true);
  };

  const handleChangePassword = async () => {
    if (!selectedStudent || !newPassword.trim()) {
      toast({ title: 'Error', description: 'Please enter a new password', variant: 'destructive' });
      return;
    }
    
    if (newPassword.length < 4) {
      toast({ title: 'Error', description: 'Password must be at least 4 characters', variant: 'destructive' });
      return;
    }
    
    setChangingPassword(true);
    try {
      await updateUserPassword(selectedStudent.id, newPassword);
      toast({ 
        title: 'Password Updated', 
        description: `Password changed for ${selectedStudent.name}` 
      });
      setShowPasswordDialog(false);
      setSelectedStudent(null);
      setNewPassword('');
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setChangingPassword(false);
    }
  };

  const getClassName = (classId: string) => {
    return classes.find(c => c.id === classId)?.name || classId;
  };

  const getSubjectName = (subjectId: string) => {
    return subjects.find(s => s.id === subjectId)?.name || subjectId;
  };

  // Get discipline stars for student
  const getStudentStars = (studentId: string) => {
    const stars = allDisciplineStars.find(s => s.userId === studentId);
    return stars?.stars || 0;
  };

  // All tabs for navigation
  const allTabs = [
    { id: 'overview', label: 'Overview', icon: Home, shortLabel: 'Home' },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, shortLabel: 'Analytics' },
    { id: 'myProgress', label: 'My Progress', icon: TrendingUp, shortLabel: 'Progress' },
    { id: 'students', label: 'Students', icon: GraduationCap, shortLabel: 'Students' },
    { id: 'syllabus', label: 'Syllabus', icon: BookOpen, shortLabel: 'Syllabus' },
    { id: 'homework', label: 'Homework', icon: ClipboardList, shortLabel: 'Homework' },
    { id: 'studentProgress', label: 'Student Progress', icon: Users, shortLabel: 'Progress' },
    { id: 'tests', label: 'Tests', icon: FileText, shortLabel: 'Tests' },
    { id: 'discipline', label: 'Discipline', icon: Star, shortLabel: 'Discipline' },
    { id: 'fees', label: 'Fees', icon: DollarSign, shortLabel: 'Fees' },
  ];

  // Primary tabs for bottom nav (mobile)
  const primaryTabs = allTabs.slice(0, 4);
  const moreTabs = allTabs.slice(4);

  // Stats data for compact pills
  const statsData = [
    { label: 'Students', value: allStudents.length, icon: GraduationCap, color: 'text-green-600', bgColor: 'bg-green-100' },
    { label: 'Classes', value: classes.length, icon: BookOpen, color: 'text-blue-600', bgColor: 'bg-blue-100' },
    { label: 'Subjects', value: subjects.length, icon: BookOpen, color: 'text-purple-600', bgColor: 'bg-purple-100' },
  ];

  // Always show class selector first if no class is selected
  // This allows teacher to manage classes/subjects from the first screen
  if (!selectedClass) {
    return <IndependentTeacherClassSelector onSelect={handleClassSelect} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-green-50/30 pb-20 md:pb-6">
      {/* Modern Header - Compact on Mobile */}
      <div className="sticky top-0 z-40 bg-white/80 backdrop-blur-lg border-b border-green-100">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-3 md:py-4">
          <div className="flex items-center justify-between gap-3">
            {/* Left - Back Button & Title */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {selectedClass && selectedClass.classId && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={handleBackToSelector}
                  className="text-muted-foreground shrink-0 p-1 md:p-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              )}
              <div className="min-w-0">
                <h1 className="text-lg md:text-2xl font-bold text-gray-900 truncate">
                  {selectedClass && selectedClass.classId 
                    ? `${selectedClass.className}` 
                    : `${user?.name}'s Dashboard`}
                </h1>
                <p className="text-xs md:text-sm text-muted-foreground hidden sm:block truncate">
                  {selectedClass && selectedClass.classId 
                    ? `${selectedClass.subjectName} • ${classStudents.length} students`
                    : 'Manage your classes, subjects, and students'}
                </p>
              </div>
            </div>
            
            {/* Right - Referral Code (Compact) */}
            {user?.referralCode && (
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex items-center gap-1.5 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-full px-2.5 py-1 md:px-4 md:py-1.5 shadow-lg shadow-green-200"
              >
                <KeyRound className="w-3 h-3 md:w-4 md:h-4 opacity-80" />
                <span className="text-xs md:text-base font-bold tracking-wide">{user.referralCode}</span>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-5 w-5 md:h-7 md:w-7 p-0 text-white hover:bg-white/20 rounded-full" 
                  onClick={copyReferralCode}
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </Button>
              </motion.div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-3 md:px-6 py-4 md:py-6 space-y-4 md:space-y-6">
        
        {/* Desktop Tabs - Hidden on Mobile */}
        <div className="hidden md:flex gap-2 overflow-x-auto pb-2">
          {allTabs.map((tab) => (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? 'default' : 'outline'}
              className={`${activeTab === tab.id ? 'bg-green-600 hover:bg-green-700' : 'hover:bg-green-50'} transition-all`}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
            >
              <tab.icon className="w-4 h-4 mr-2" />
              {tab.label}
            </Button>
          ))}
        </div>

        {/* Tab Content with AnimatePresence */}
        <AnimatePresence mode="wait">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Stats Pills - Horizontal Scroll on Mobile */}
              <div className="flex md:grid md:grid-cols-4 gap-3 overflow-x-auto pb-2 -mx-3 px-3 md:mx-0 md:px-0 scrollbar-hide">
                {statsData.map((stat, index) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="flex-shrink-0 md:flex-shrink"
                  >
                    <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-shadow rounded-xl overflow-hidden">
                      <CardContent className="p-3 md:p-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-2 md:p-2.5 rounded-xl ${stat.bgColor}`}>
                            <stat.icon className={`w-4 h-4 md:w-5 md:h-5 ${stat.color}`} />
                          </div>
                          <div>
                            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-wide">{stat.label}</p>
                            <p className={`text-xl md:text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
                {/* Referral Code Card */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: statsData.length * 0.05 }}
                  className="flex-shrink-0 md:flex-shrink"
                >
                  <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-shadow rounded-xl overflow-hidden">
                    <CardContent className="p-3 md:p-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 md:p-2.5 rounded-xl bg-orange-100">
                          <KeyRound className="w-4 h-4 md:w-5 md:h-5 text-orange-600" />
                        </div>
                        <div>
                          <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-wide">Referral Code</p>
                          <p className="text-lg md:text-xl font-bold text-orange-600">{user?.referralCode}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              </div>

              {/* Quick Actions - Mobile Friendly */}
              <Card className="bg-gradient-to-r from-green-600 to-emerald-600 text-white border-0 shadow-lg">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm md:text-base font-medium">Quick Actions</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
                    <Button 
                      variant="secondary" 
                      className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                      onClick={() => setActiveTab('myProgress')}
                    >
                      <TrendingUp className="w-4 h-4" />
                      <span className="text-xs">My Progress</span>
                    </Button>
                    <Button 
                      variant="secondary" 
                      className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                      onClick={() => setActiveTab('students')}
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span className="text-xs">Students</span>
                    </Button>
                    <Button 
                      variant="secondary" 
                      className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                      onClick={() => setActiveTab('homework')}
                    >
                      <ClipboardList className="w-4 h-4" />
                      <span className="text-xs">Homework</span>
                    </Button>
                    <Button 
                      variant="secondary" 
                      className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                      onClick={() => setActiveTab('fees')}
                    >
                      <DollarSign className="w-4 h-4" />
                      <span className="text-xs">Fees</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Analytics Tab */}
          {activeTab === 'analytics' && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <ClassAnalytics
                classId={selectedClass?.classId || ''}
                subjectId={selectedClass?.subjectId || ''}
                students={classStudents}
                tests={subjectTests}
                testMarks={allTestMarks}
                disciplineStars={allDisciplineStars}
                getClassName={(classId) => classes.find(c => c.id === classId)?.name || classId}
                getSubjectName={(subjectId) => subjects.find(s => s.id === subjectId)?.name || subjectId}
              />
            </motion.div>
          )}

          {/* My Progress Tab - Teacher's syllabus completion */}
          {activeTab === 'myProgress' && (
            <motion.div
              key="myProgress"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <h2 className="text-xl font-semibold">Syllabus Completion Progress</h2>
              <p className="text-muted-foreground">
                Track what you've taught in class
                {usePredefined ? ' (Using Predefined Syllabus)' : ' (Using Custom Syllabus)'}
              </p>
              
              {loadingSubjects ? (
                <Card>
                  <CardContent className="py-8 text-center">
                    <Loader2 className="w-8 h-8 mx-auto animate-spin text-gray-400 mb-4" />
                    <p className="text-muted-foreground">Loading subjects...</p>
                  </CardContent>
                </Card>
              ) : subjectsForProgress.length > 0 ? (
                subjectsForProgress.map((subject) => (
                  <TeacherSyllabusProgress key={subject.id} subject={subject as any} />
                ))
              ) : (
                <Card>
                  <CardContent className="py-8 text-center">
                    <BookOpen className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <p className="text-muted-foreground mb-2">
                      {usePredefined 
                        ? 'No predefined subjects available.' 
                        : 'No custom subjects created yet.'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {usePredefined 
                        ? 'Contact admin or switch to custom syllabus in Syllabus tab.' 
                        : 'Go to Syllabus tab to create your custom subjects.'}
                    </p>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          )}

          {/* Syllabus Tab */}
          {activeTab === 'syllabus' && (
            <motion.div
              key="syllabus"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <SyllabusManager />
            </motion.div>
          )}

          {/* Student Progress Tab */}
          {activeTab === 'studentProgress' && (
            <motion.div
              key="studentProgress"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Class/Subject Selector */}
              <div className="flex flex-wrap gap-4">
                <div className="w-full md:w-auto">
                  <Label>Select Class</Label>
                  <select
                    className="border rounded px-3 py-2 mt-1 w-full"
                    value={selectedClassId || ''}
                    onChange={(e) => setSelectedClassId(e.target.value || null)}
                  >
                    <option value="">All Classes</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>{cls.name}</option>
                    ))}
                  </select>
                </div>
                <div className="w-full md:w-auto">
                  <Label>Select Subject</Label>
                  <select
                    className="border rounded px-3 py-2 mt-1 w-full"
                    value={selectedSubjectId || ''}
                    onChange={(e) => setSelectedSubjectId(e.target.value || null)}
                  >
                    <option value="">Select Subject</option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>{sub.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedSubjectId ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Track Student Progress - {getSubjectName(selectedSubjectId)}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {classStudents.length === 0 ? (
                      <p className="text-center text-muted-foreground py-8">No students to track</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b">
                              <th className="text-left py-2 px-2">Student</th>
                              <th className="text-center py-2 px-2">Lecture</th>
                              <th className="text-center py-2 px-2">NCERT</th>
                              <th className="text-center py-2 px-2">Level 1</th>
                              <th className="text-center py-2 px-2">Level 2</th>
                              <th className="text-center py-2 px-2">Notes</th>
                              <th className="text-center py-2 px-2">Overall</th>
                            </tr>
                          </thead>
                          <tbody>
                            {classStudents.map((student) => {
                              const progress = getStudentProgress(student.id);
                              const firstTopic = progress?.items?.[0];
                              const percentage = getProgressPercentage(progress);
                              return (
                                <tr key={student.id} className="border-b">
                                  <td className="py-2 px-2 font-medium">{student.name}</td>
                                  <td className="py-2 px-2 text-center">
                                    <button
                                      className={`w-6 h-6 rounded ${firstTopic?.lectureCompleted ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
                                      onClick={() => firstTopic && handleProgressUpdate(student.id, firstTopic.topicId, 'lectureCompleted', !firstTopic.lectureCompleted)}
                                    >
                                      {firstTopic?.lectureCompleted ? '✓' : ''}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <button
                                      className={`w-6 h-6 rounded ${firstTopic?.ncertCompleted ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
                                      onClick={() => firstTopic && handleProgressUpdate(student.id, firstTopic.topicId, 'ncertCompleted', !firstTopic.ncertCompleted)}
                                    >
                                      {firstTopic?.ncertCompleted ? '✓' : ''}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <button
                                      className={`w-6 h-6 rounded ${firstTopic?.level1Completed ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
                                      onClick={() => firstTopic && handleProgressUpdate(student.id, firstTopic.topicId, 'level1Completed', !firstTopic.level1Completed)}
                                    >
                                      {firstTopic?.level1Completed ? '✓' : ''}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <button
                                      className={`w-6 h-6 rounded ${firstTopic?.level2Completed ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
                                      onClick={() => firstTopic && handleProgressUpdate(student.id, firstTopic.topicId, 'level2Completed', !firstTopic.level2Completed)}
                                    >
                                      {firstTopic?.level2Completed ? '✓' : ''}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <button
                                      className={`w-6 h-6 rounded ${firstTopic?.notesCompleted ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
                                      onClick={() => firstTopic && handleProgressUpdate(student.id, firstTopic.topicId, 'notesCompleted', !firstTopic.notesCompleted)}
                                    >
                                      {firstTopic?.notesCompleted ? '✓' : ''}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <div className="flex items-center gap-2">
                                      <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                                        <div 
                                          className="h-full bg-purple-600 rounded-full"
                                          style={{ width: `${percentage}%` }}
                                        />
                                      </div>
                                      <span className="text-xs">{percentage}%</span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="py-8 text-center">
                    <BarChart3 className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <p className="text-muted-foreground">Select a subject to track student progress</p>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          )}

          {/* Tests Tab */}
          {activeTab === 'tests' && (
            <motion.div
              key="tests"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Subject Selector */}
              <div className="w-full md:w-auto">
                <Label>Select Subject</Label>
                <select
                  className="border rounded px-3 py-2 mt-1 w-full"
                  value={selectedSubjectId || ''}
                  onChange={(e) => setSelectedSubjectId(e.target.value || null)}
                >
                  <option value="">Select Subject</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.name}</option>
                  ))}
                </select>
              </div>

              {selectedSubjectId && (
                <>
                  {/* Add Test Form */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Create New Test</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <Input
                          placeholder="Test Name"
                          value={newTestName}
                          onChange={(e) => setNewTestName(e.target.value)}
                          className="w-full"
                        />
                        <Input
                          placeholder="Max Marks"
                          type="number"
                          value={newTestMaxMarks}
                          onChange={(e) => setNewTestMaxMarks(e.target.value)}
                          className="w-full"
                        />
                        <Input
                          placeholder="Chapter ID"
                          value={newTestChapterId}
                          onChange={(e) => setNewTestChapterId(e.target.value)}
                          className="w-full"
                        />
                        <Button onClick={handleAddTest} disabled={isLoading || !newTestName || !newTestMaxMarks} className="w-full">
                          {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                          Add Test
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Tests List */}
                  {subjectTests.length === 0 ? (
                    <Card>
                      <CardContent className="py-8 text-center">
                        <FileText className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                        <p className="text-muted-foreground">No tests created yet</p>
                      </CardContent>
                    </Card>
                  ) : (
                    subjectTests.map((test) => (
                      <Card key={test.id}>
                        <CardHeader>
                          <div className="flex items-center justify-between">
                            <div>
                              <CardTitle>{test.testName}</CardTitle>
                              <p className="text-sm text-muted-foreground">Max Marks: {test.maxMarks}</p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-red-500"
                              onClick={() => handleDeleteTest(test.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b">
                                  <th className="text-left py-2">Student</th>
                                  <th className="text-left py-2">Class</th>
                                  <th className="text-left py-2">Marks</th>
                                  <th className="text-left py-2">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {classStudents.map((student) => {
                                  const marks = allTestMarks.find(m => m.testId === test.id && m.userId === student.id);
                                  return (
                                    <tr key={student.id} className="border-b">
                                      <td className="py-2">{student.name}</td>
                                      <td className="py-2">{getClassName(student.classId || '')}</td>
                                      <td className="py-2">
                                        {marks ? `${marks.marks}/${test.maxMarks}` : 'Not entered'}
                                      </td>
                                      <td className="py-2">
                                        <input
                                          type="number"
                                          min="0"
                                          max={test.maxMarks}
                                          placeholder="Enter marks"
                                          className="border rounded px-2 py-1 w-24 text-sm"
                                          onKeyPress={(e) => {
                                            if (e.key === 'Enter') {
                                              const value = parseInt((e.target as HTMLInputElement).value);
                                              if (!isNaN(value)) {
                                                handleEnterMarks(test.id, student.id, test.chapterId, value, test.maxMarks);
                                                (e.target as HTMLInputElement).value = '';
                                              }
                                            }
                                          }}
                                        />
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </>
              )}
            </motion.div>
          )}

          {/* Homework Tab */}
          {activeTab === 'homework' && (
            <motion.div
              key="homework"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <AnnouncementsManager
                selectedClassId={selectedClass?.classId || null}
                selectedSubjectId={selectedClass?.subjectId || null}
              />
            </motion.div>
          )}

          {/* Discipline Tab */}
          {activeTab === 'discipline' && (
            <motion.div
              key="discipline"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Star className="w-5 h-5 text-yellow-500" />
                    Discipline Stars
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {allStudents.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">No students</p>
                  ) : (
                    <div className="space-y-2">
                      {allStudents.map((student) => (
                        <div key={student.id} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
                          <div>
                            <p className="font-medium">{student.name}</p>
                            <p className="text-sm text-muted-foreground">{getClassName(student.classId || '')}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xl">⭐</span>
                            <span className="font-bold text-lg">{getStudentStars(student.id)}</span>
                            <div className="flex gap-1 ml-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-green-600 hover:bg-green-50"
                                onClick={() => handleDisciplineUpdate(student.id, 1, 'Good behavior')}
                              >
                                +1
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600 hover:bg-red-50"
                                onClick={() => handleDisciplineUpdate(student.id, -1, 'Misconduct')}
                              >
                                -1
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Students Tab */}
          {activeTab === 'students' && (
            <motion.div
              key="students"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <GraduationCap className="w-5 h-5" />
                    All Students ({allStudents.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {allStudents.length === 0 ? (
                    <div className="text-center py-8">
                      <p className="text-muted-foreground mb-2">No students registered yet</p>
                      <p className="text-sm text-muted-foreground">
                        Share your referral code: <strong className="text-green-600">{user?.referralCode}</strong>
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b">
                            <th className="text-left py-2 px-4">Name</th>
                            <th className="text-left py-2 px-4">Username</th>
                            <th className="text-left py-2 px-4">Class</th>
                            <th className="text-left py-2 px-4">Progress</th>
                            <th className="text-left py-2 px-4">Stars</th>
                            <th className="text-left py-2 px-4 hidden md:table-cell">Parent Phone</th>
                            <th className="text-left py-2 px-4">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allStudents.map((student) => {
                            const progress = getStudentProgress(student.id);
                            const percentage = getProgressPercentage(progress);
                            const selectedSubjectName = selectedClass?.subjectName || '';
                            const selectedClassName = selectedClass?.className || '';
                            return (
                              <tr key={student.id} className="border-b hover:bg-gray-50">
                                <td className="py-2 px-4">{student.name}</td>
                                <td className="py-2 px-4">{student.username}</td>
                                <td className="py-2 px-4">
                                  <Badge variant="outline">{getClassName(student.classId || '')}</Badge>
                                </td>
                                <td className="py-2 px-4">
                                  <div className="flex items-center gap-2">
                                    <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                                      <div 
                                        className="h-full bg-purple-600 rounded-full"
                                        style={{ width: `${percentage}%` }}
                                      />
                                    </div>
                                    <span className="text-sm text-muted-foreground">{percentage}%</span>
                                  </div>
                                </td>
                                <td className="py-2 px-4">
                                  <span className="flex items-center gap-1">
                                    <span>⭐</span>
                                    <span>{getStudentStars(student.id)}</span>
                                  </span>
                                </td>
                                <td className="py-2 px-4 hidden md:table-cell">
                                  {student.parentPhone ? (
                                    <span className="text-sm">{student.parentPhone}</span>
                                    ) : (
                                    <span className="text-sm text-muted-foreground">-</span>
                                    )}
                                </td>
                                <td className="py-2 px-4">
                                  <div className="flex items-center gap-2">
                                    <WhatsAppDropdown
                                      student={student}
                                      teacherName={user?.name || 'Teacher'}
                                      subjectName={selectedSubjectName}
                                      className2={selectedClassName}
                                      progressPercentage={percentage}
                                      taughtProgressPercentage={0}
                                      instituteName={user?.name}
                                      totalStars={getStudentStars(student.id)}
                                    />
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => handleOpenPasswordDialog({ 
                                        id: student.id, 
                                        name: student.name, 
                                        username: student.username || '' 
                                      })}
                                    >
                                      <KeyRound className="w-4 h-4" />
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Fees Tab */}
          {activeTab === 'fees' && user && (
            <motion.div
              key="fees"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <FeeCollection
                ownerId={user.id}
                ownerType="independent_teacher"
                classes={classes}
                students={allStudents.map(s => ({
                  id: s.id,
                  name: s.name,
                  classId: s.classId || '',
                  className: getClassName(s.classId || ''),
                  parentPhone: s.parentPhone
                }))}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50 safe-area-pb">
        <div className="flex items-center justify-around py-1">
          {primaryTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex flex-col items-center justify-center py-2 px-3 min-w-[60px] transition-colors relative ${
                activeTab === tab.id 
                  ? 'text-green-600' 
                  : 'text-gray-500'
              }`}
            >
              <tab.icon className={`w-5 h-5 ${activeTab === tab.id ? 'text-green-600' : ''}`} />
              <span className="text-[10px] mt-1 font-medium">{tab.shortLabel}</span>
              {activeTab === tab.id && (
                <motion.div 
                  layoutId="activeTab"
                  className="absolute -bottom-0 w-12 h-0.5 bg-green-600 rounded-full"
                />
              )}
            </button>
          ))}
          
          {/* More Menu */}
          <div className="relative">
            <button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className={`flex flex-col items-center justify-center py-2 px-3 min-w-[60px] transition-colors ${
                moreTabs.some(t => t.id === activeTab) ? 'text-green-600' : 'text-gray-500'
              }`}
            >
              <MoreHorizontal className="w-5 h-5" />
              <span className="text-[10px] mt-1 font-medium">More</span>
            </button>
            
            <AnimatePresence>
              {showMoreMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="absolute bottom-full right-0 mb-2 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden min-w-[160px] max-h-[60vh] overflow-y-auto"
                >
                  {moreTabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id as typeof activeTab);
                        setShowMoreMenu(false);
                      }}
                      className={`flex items-center gap-3 w-full px-4 py-3 text-left transition-colors ${
                        activeTab === tab.id 
                          ? 'bg-green-50 text-green-600' 
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <tab.icon className="w-4 h-4" />
                      <span className="text-sm">{tab.label}</span>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Password Change Dialog */}
      <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-green-600" />
              Change Student Password
            </DialogTitle>
            <DialogDescription>
              Change password for <strong>{selectedStudent?.name}</strong> ({selectedStudent?.username})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Minimum 4 characters</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPasswordDialog(false)}>Cancel</Button>
            <Button onClick={handleChangePassword} disabled={changingPassword || newPassword.length < 4} className="bg-green-600 hover:bg-green-700">
              {changingPassword ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Update Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Global Styles for hiding scrollbar */}
      <style jsx global>{`
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .safe-area-pb {
          padding-bottom: env(safe-area-inset-bottom);
        }
      `}</style>
    </div>
  );
}
