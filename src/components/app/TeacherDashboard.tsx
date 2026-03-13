'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore, useAppStore, TeacherAssignment, SyllabusAssignment } from '@/lib/store';
import { 
  subscribeToInstitute,
  subscribeToAllStudents,
  subscribeToProgressForStudents,
  subscribeToTestsForSubjects,
  subscribeToTestMarksForTests,
  subscribeToDisciplineStarsForStudents,
  updateProgressItem,
  enterTestMarks,
  createTest,
  deleteTest,
  updateDisciplineStars,
  getPredefinedSubjectsForClasses,
  subscribeToCustomSubjectsForInstitute,
  getUser,
  Subject,
  CustomSubject,
  getStudentsForInstitute,
  updateUserPassword,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  subscribeToAnnouncementsForTeacher,
  subscribeToAnnouncementCompletions,
  updateAnnouncementTotalStudents,
  Announcement,
  AnnouncementCompletion,
  TaughtProgress,
  subscribeToTaughtProgress
} from '@/lib/firebase-service';
import { Textarea } from '@/components/ui/textarea';
import { SyllabusManager } from '@/components/app/SyllabusManager';
import { TeacherSyllabusProgress } from '@/components/app/TeacherSyllabusProgress';
import { TeacherClassSelector } from '@/components/app/TeacherClassSelector';
import { ClassAnalytics } from '@/components/app/ClassAnalytics';
import { StudentProgressTracker } from '@/components/app/StudentProgressTracker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { 
  GraduationCap, 
  BookOpen, 
  Users, 
  BarChart3, 
  FileText, 
  Star,
  Trash2,
  Loader2,
  ArrowLeft,
  Plus,
  TrendingUp,
  User,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  Building2,
  ClipboardList,
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  MessageCircle,
  Home,
  MoreHorizontal
} from 'lucide-react';
import { 
  WhatsAppDropdown, 
  CustomMessageDialog 
} from '@/components/app/WhatsAppMessaging';

export function TeacherDashboard() {
  const { user } = useAuthStore();
  const { 
    institute, 
    setInstitute,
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

  const [activeTab, setActiveTab] = useState<'overview' | 'myProgress' | 'syllabus' | 'studentProgress' | 'analytics' | 'tests' | 'discipline' | 'students' | 'homework'>('overview');
  const [isLoading, setIsLoading] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  
  // Subjects with chapters for syllabus progress tracking
  const [predefinedSubjects, setPredefinedSubjects] = useState<Subject[]>([]);
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [syllabusAssignmentsLocal, setSyllabusAssignmentsLocal] = useState<SyllabusAssignment[]>([]);
  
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
  const [copied, setCopied] = useState(false);

  // Taught progress for comparison with students
  const [taughtProgress, setTaughtProgress] = useState<TaughtProgress | null>(null);

  // Homework/Announcements state
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementCompletions, setAnnouncementCompletions] = useState<Record<string, AnnouncementCompletion[]>>({});
  const [newAnnouncement, setNewAnnouncement] = useState<{
    type: 'homework' | 'message' | 'exam_notice';
    title: string;
    description: string;
    dueDate: string;
    expiryDate: string;
  }>({ type: 'homework', title: '', description: '', dueDate: '', expiryDate: '' });
  const [creatingAnnouncement, setCreatingAnnouncement] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  // Get teacher's assignments
  const assignments = user?.assignments || [];

  // Use selected class/subject from assignment
  const selectedClassId = teacherSelectedAssignment?.classId || null;
  const selectedSubjectId = teacherSelectedAssignment?.subjectId || null;
  
  console.log('[TeacherDashboard] teacherSelectedAssignment:', teacherSelectedAssignment);
  console.log('[TeacherDashboard] selectedClassId:', selectedClassId, 'selectedSubjectId:', selectedSubjectId);
  console.log('[TeacherDashboard] user?.syllabusAssignments:', user?.syllabusAssignments);
  console.log('[TeacherDashboard] predefinedSubjects count:', predefinedSubjects.length);
  console.log('[TeacherDashboard] predefinedSubjects IDs:', predefinedSubjects.map(s => s.id));
  
  // Get class number from selected class
  const selectedClassName = selectedClassId ? (institute?.classes.find(c => c.id === selectedClassId)?.name || '') : '';
  const selectedClassNumber = parseInt(selectedClassName.match(/\d+/)?.[0] || '0');
  
  // Get subject name from selected subject
  const selectedSubjectName = selectedSubjectId ? (institute?.subjects.find(s => s.id === selectedSubjectId)?.name || '') : '';
  
  // Get the syllabus assignment for the selected class-subject
  // Use local state (loaded from Firebase) first, then fallback to auth store
  const syllabusAssignment = syllabusAssignmentsLocal.find(
    a => a.classId === selectedClassId && a.subjectId === selectedSubjectId
  ) || user?.syllabusAssignments?.find(
    a => a.classId === selectedClassId && a.subjectId === selectedSubjectId
  );
  
  console.log('[TeacherDashboard] syllabusAssignmentsLocal:', syllabusAssignmentsLocal);
  console.log('[TeacherDashboard] user?.syllabusAssignments:', user?.syllabusAssignments);
  console.log('[TeacherDashboard] syllabusAssignment found:', syllabusAssignment);
  
  // Determine which subjects to use for progress tracking based on syllabus assignment
  // Only return subjects if syllabus is properly assigned
  const subjectsForProgress = (() => {
    // No syllabus assigned - return empty so user sees "Select syllabus first" message
    if (!syllabusAssignment?.syllabusId) {
      console.log('No syllabus assignment found for:', { selectedClassNumber, selectedSubjectName });
      return [];
    }
    
    if (syllabusAssignment.syllabusType === 'predefined') {
      // Find the predefined subject by syllabusId
      // Try both with underscores and spaces (handle both old and new format)
      let found = predefinedSubjects.find(s => s.id === syllabusAssignment.syllabusId);
      
      // Try with underscores if not found (new format)
      if (!found && syllabusAssignment.syllabusId.includes(' ')) {
        const normalizedId = syllabusAssignment.syllabusId.replace(/\s+/g, '_');
        found = predefinedSubjects.find(s => s.id === normalizedId);
        console.log('Trying normalized ID with underscores:', normalizedId, 'found:', !!found);
      }
      
      // Try with spaces if not found (old format)
      if (!found && syllabusAssignment.syllabusId.includes('_')) {
        const oldFormatId = syllabusAssignment.syllabusId.replace(/_/g, ' ');
        found = predefinedSubjects.find(s => s.id === oldFormatId);
        console.log('Trying old format ID with spaces:', oldFormatId, 'found:', !!found);
      }
      
      if (!found) {
        // Try to find by class number and name from syllabusName
        const classNum = parseInt(syllabusAssignment.syllabusName?.match(/Class (\d+)/)?.[1] || '0');
        const subjName = syllabusAssignment.syllabusName?.replace(/CBSE Class \d+ /, '').toLowerCase().trim();
        
        if (classNum && subjName) {
          found = predefinedSubjects.find(
            s => s.classNumber === classNum && 
                 (s.name.toLowerCase().trim() === subjName || 
                  s.name.toLowerCase().trim().includes(subjName) ||
                  subjName.includes(s.name.toLowerCase().trim()))
          );
          console.log('Fallback lookup for predefined:', { classNum, subjName, found: !!found, availableSubjects: predefinedSubjects.map(s => ({ id: s.id, name: s.name, classNumber: s.classNumber })) });
        }
      } else {
        console.log('Found predefined subject by ID:', found.name, found.id);
      }
      
      return found ? [found] : [];
    } else if (syllabusAssignment.syllabusType === 'custom') {
      // Find the custom subject by syllabusId
      const found = customSubjects.find(s => s.id === syllabusAssignment.syllabusId);
      console.log('Looking for custom subject:', syllabusAssignment.syllabusId, 'found:', !!found);
      return found ? [found] : [];
    }
    
    return [];
  })();

  useEffect(() => {
    if (!user?.instituteId) return;
    
    // Store unsubscribes for cleanup
    let unsubProgress: (() => void) | undefined;
    let unsubTests: (() => void) | undefined;
    let unsubTestMarks: (() => void) | undefined;
    let unsubDiscipline: (() => void) | undefined;
    
    const unsubInstitute = subscribeToInstitute(user.instituteId, (inst) => {
      setInstitute(inst);
    });
    
    // Fetch students once (optimized) - then set up filtered subscriptions
    getStudentsForInstitute(user.instituteId).then(students => {
      setAllStudents(students);
      
      // Get student IDs for filtered subscriptions
      const studentIds = students.map(s => s.id);
      
      // Get subject IDs from teacher's assignments
      const subjectIds = assignments.map(a => a.subjectId);
      
      console.log('[TeacherDashboard] Setting up optimized subscriptions for:', { 
        studentCount: studentIds.length, 
        subjectCount: subjectIds.length 
      });
      
      // Set up OPTIMIZED subscriptions with filtering
      unsubProgress = subscribeToProgressForStudents(studentIds, (progress) => {
        setAllProgress(progress);
      });

      unsubTests = subscribeToTestsForSubjects(subjectIds, (tests) => {
        setAllTests(tests);
        
        // Once we have tests, subscribe to their marks
        const testIds = tests.map(t => t.id);
        if (testIds.length > 0) {
          unsubTestMarks = subscribeToTestMarksForTests(testIds, (marks) => {
            setAllTestMarks(marks);
          });
        }
      });
      
      unsubDiscipline = subscribeToDisciplineStarsForStudents(studentIds, (stars) => {
        setAllDisciplineStars(stars);
      });
    }).catch(err => {
      console.error('Error fetching students:', err);
    });

    return () => {
      unsubInstitute();
      if (unsubProgress) unsubProgress();
      if (unsubTests) unsubTests();
      if (unsubTestMarks) unsubTestMarks();
      if (unsubDiscipline) unsubDiscipline();
    };
  }, [user?.instituteId, assignments]);

  // Load subjects with chapters for progress tracking - ONLY for assigned classes
  useEffect(() => {
    if (!user?.id) return;
    
    let unsubCustom: (() => void) | undefined;
    
    const loadSubjects = async () => {
      setLoadingSubjects(true);
      try {
        // Get unique class numbers from teacher's assignments
        const classNumbers = [...new Set(
          assignments
            .map(a => {
              const className = institute?.classes.find(c => c.id === a.classId)?.name || '';
              return parseInt(className.match(/\d+/)?.[0] || '0');
            })
            .filter(n => n > 0)
        )];
        
        console.log('[TeacherDashboard] Loading predefined subjects for classes:', classNumbers);
        
        // Load ONLY predefined subjects for teacher's assigned classes
        if (classNumbers.length > 0) {
          const predefined = await getPredefinedSubjectsForClasses(classNumbers);
          setPredefinedSubjects(predefined);
          console.log('[TeacherDashboard] Loaded predefined subjects:', predefined.length);
        } else {
          setPredefinedSubjects([]);
        }
        
        // Load syllabus assignments from Firebase
        const userData = await getUser(user.id);
        console.log('[TeacherDashboard] Loaded userData from Firebase:', userData?.syllabusAssignments);
        if (userData?.syllabusAssignments) {
          setSyllabusAssignmentsLocal(userData.syllabusAssignments);
        }
        
        // Subscribe to custom subjects for institute
        if (user.instituteId) {
          unsubCustom = subscribeToCustomSubjectsForInstitute(user.instituteId, (subjects) => {
            setCustomSubjects(subjects);
          });
        }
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
  }, [user?.id, user?.instituteId, assignments, institute?.classes]);

  // Refresh syllabus assignments when switching to myProgress tab
  useEffect(() => {
    if (activeTab === 'myProgress' && user?.id) {
      const refreshSyllabusAssignments = async () => {
        try {
          const userData = await getUser(user.id);
          console.log('[TeacherDashboard] Refreshed userData for myProgress tab:', userData?.syllabusAssignments);
          if (userData?.syllabusAssignments) {
            setSyllabusAssignmentsLocal(userData.syllabusAssignments);
          }
        } catch (error) {
          console.error('Error refreshing syllabus assignments:', error);
        }
      };
      refreshSyllabusAssignments();
    }
  }, [activeTab, user?.id]);

  // Subscribe to announcements for this class
  useEffect(() => {
    if (!user?.id || !selectedClassId) return;

    const unsubscribe = subscribeToAnnouncementsForTeacher(
      user.id,
      (announcementsData) => {
        // Filter announcements for the selected class and non-expired
        const now = new Date();
        const filtered = announcementsData.filter(a => {
          const isForClass = a.classId === selectedClassId;
          const notExpired = !a.expiryDate || new Date(a.expiryDate) > now;
          return isForClass && notExpired;
        });
        setAnnouncements(filtered);

        // Subscribe to completions for each announcement
        filtered.forEach(announcement => {
          subscribeToAnnouncementCompletions(announcement.id, (completions) => {
            setAnnouncementCompletions(prev => ({
              ...prev,
              [announcement.id]: completions
            }));
          });
        });
      },
      selectedClassId
    );

    return () => {
      unsubscribe();
    };
  }, [user?.id, selectedClassId]);

  // Subscribe to taught progress for comparison with students
  // IMPORTANT: TaughtProgress is stored with subjectId = institute's subject UUID (selectedSubjectId)
  // NOT with the syllabusId (like "class11_chemistry")
  useEffect(() => {
    if (!user?.id || !selectedSubjectId) {
      setTaughtProgress(null);
      return;
    }

    const unsubscribe = subscribeToTaughtProgress(user.id, selectedSubjectId, (progress) => {
      console.log('[TeacherDashboard] Received taught progress for subject', selectedSubjectId, ':', progress);
      setTaughtProgress(progress);
    });

    return () => unsubscribe();
  }, [user?.id, selectedSubjectId]);

  // Handle class selection from selector
  const handleClassSelect = (assignment: TeacherAssignment) => {
    setTeacherSelectedAssignment(assignment);
    setActiveTab('overview');
  };

  // Handle going back to selector
  const handleBackToSelector = () => {
    setTeacherSelectedAssignment(null);
  };

  // Get students for selected class - check both direct classId and enrollments
  const classStudents = allStudents.filter(s => {
    // Check direct classId match
    if (s.classId === selectedClassId) return true;
    // Check if student has enrollment for this class
    if (s.enrollments && s.enrollments.some(e => e.classId === selectedClassId)) return true;
    return false;
  });
  
  // Get subject info
  const getClassName = (classId: string) => institute?.classes.find(c => c.id === classId)?.name || classId;
  const getSubjectName = (subjectId: string) => institute?.subjects.find(s => s.id === subjectId)?.name || subjectId;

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

  // Get tests for this subject
  const subjectTests = allTests.filter(t => t.subjectId === selectedSubjectId);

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

  const handleDeleteTest = async (testId: string) => {
    try {
      await deleteTest(testId);
      toast({ title: 'Test Deleted', description: 'Test has been removed' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleEnterMarks = async (testId: string, studentId: string, chapterId: string, marks: number, maxMarks: number) => {
    if (!selectedSubjectId) return;
    try {
      await enterTestMarks(testId, studentId, chapterId, selectedSubjectId, marks, maxMarks);
      toast({ title: 'Marks Saved', description: 'Student marks have been recorded' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleDisciplineUpdate = async (studentId: string, change: number, reason: string) => {
    try {
      await updateDisciplineStars(studentId, change, reason);
      toast({ title: 'Stars Updated', description: `${change > 0 ? '+' : ''}${change} stars ${reason}` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  // Handle creating announcement
  const handleCreateAnnouncement = async () => {
    if (!user?.id || !selectedClassId || !newAnnouncement.title.trim() || !newAnnouncement.description.trim()) {
      toast({ title: 'Error', description: 'Please fill in title and description', variant: 'destructive' });
      return;
    }

    setCreatingAnnouncement(true);
    try {
      const announcement = await createAnnouncement(user.id, {
        classId: selectedClassId,
        subjectId: selectedSubjectId || undefined,
        type: newAnnouncement.type,
        title: newAnnouncement.title,
        description: newAnnouncement.description,
        dueDate: newAnnouncement.dueDate ? new Date(newAnnouncement.dueDate) : undefined,
        expiryDate: newAnnouncement.expiryDate ? new Date(newAnnouncement.expiryDate) : undefined,
        instituteId: user.instituteId,
      });

      // Update total students count
      const studentCount = classStudents.length;
      if (studentCount > 0) {
        await updateAnnouncementTotalStudents(announcement.id, studentCount);
      }

      toast({ title: 'Created', description: `${newAnnouncement.type === 'homework' ? 'Homework' : 'Announcement'} created successfully` });
      setNewAnnouncement({ type: 'homework', title: '', description: '', dueDate: '', expiryDate: '' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setCreatingAnnouncement(false);
    }
  };

  // Handle deleting announcement
  const handleDeleteAnnouncement = async (announcementId: string) => {
    try {
      await deleteAnnouncement(announcementId);
      toast({ title: 'Deleted', description: 'Announcement removed successfully' });
      setSelectedAnnouncement(null);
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

  // Get discipline stars for student
  const getStudentStars = (studentId: string) => {
    const stars = allDisciplineStars.find(s => s.userId === studentId);
    return stars?.stars || 0;
  };

  // All tabs for navigation with shortLabel for mobile
  const allTabs = [
    { id: 'overview', label: 'Overview', icon: Home, shortLabel: 'Home' },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, shortLabel: 'Analytics' },
    { id: 'myProgress', label: 'My Progress', icon: TrendingUp, shortLabel: 'Progress' },
    { id: 'students', label: 'Students', icon: GraduationCap, shortLabel: 'Students' },
    { id: 'syllabus', label: 'Syllabus', icon: BookOpen, shortLabel: 'Syllabus' },
    { id: 'studentProgress', label: 'Student Progress', icon: Users, shortLabel: 'St. Progress' },
    { id: 'homework', label: 'Homework', icon: ClipboardList, shortLabel: 'Homework' },
    { id: 'tests', label: 'Tests', icon: FileText, shortLabel: 'Tests' },
    { id: 'discipline', label: 'Discipline', icon: Star, shortLabel: 'Discipline' },
  ];

  // Primary tabs for bottom nav (mobile)
  const primaryTabs = allTabs.slice(0, 4);
  const moreTabs = allTabs.slice(4);

  // Stats data for compact pills
  const statsData = [
    { label: 'Students', value: classStudents.length, icon: GraduationCap, color: 'text-purple-600', bgColor: 'bg-purple-100' },
    { label: 'Tests', value: subjectTests.length, icon: FileText, color: 'text-blue-600', bgColor: 'bg-blue-100' },
    { label: 'Class', value: getClassName(selectedClassId || '').split(' ')[0], icon: BookOpen, color: 'text-green-600', bgColor: 'bg-green-100', isString: true },
    { label: 'Avg Progress', value: classStudents.length > 0 ? Math.round(classStudents.reduce((sum, student) => {
      const progress = getStudentProgress(student.id);
      return sum + getProgressPercentage(progress);
    }, 0) / classStudents.length) + '%' : '0%', icon: TrendingUp, color: 'text-orange-600', bgColor: 'bg-orange-100', isString: true },
  ];

  // Always show class selector first if no assignment is selected
  if (!teacherSelectedAssignment) {
    return <TeacherClassSelector onSelect={handleClassSelect} />;
  }

  // Show dashboard for selected assignment
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-purple-50/30 pb-20 md:pb-6">
      {/* Sticky Header with backdrop blur */}
      <div className="sticky top-0 z-40 bg-white/80 backdrop-blur-lg border-b border-purple-100">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-3 md:py-4">
          <div className="flex items-center justify-between gap-3">
            {/* Left - Back button and Title */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleBackToSelector}
                className="text-muted-foreground h-8 w-8 p-0 md:h-9 md:w-auto md:px-2"
              >
                <ArrowLeft className="w-4 h-4 md:mr-1" />
                <span className="hidden md:inline">Change</span>
              </Button>
              <div className="min-w-0">
                <h1 className="text-base md:text-xl font-bold text-gray-900 truncate">
                  {getClassName(teacherSelectedAssignment.classId)} - {getSubjectName(teacherSelectedAssignment.subjectId)}
                </h1>
                <p className="text-xs text-muted-foreground hidden sm:block">
                  {classStudents.length} students enrolled
                </p>
              </div>
            </div>
            
            {/* Right - Referral Code (Compact on Mobile) */}
            {institute?.referralCode && (
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex items-center gap-1.5 md:gap-2 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-full px-2.5 py-1 md:px-4 md:py-2 shadow-lg shadow-purple-200"
              >
                <KeyRound className="w-3 h-3 md:w-4 md:h-4 opacity-80" />
                <span className="text-xs md:text-base font-bold tracking-wide">{institute.referralCode}</span>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-5 w-5 md:h-7 md:w-7 p-0 text-white hover:bg-white/20 rounded-full" 
                  onClick={() => {
                    navigator.clipboard.writeText(institute.referralCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                    toast({ title: 'Copied!', description: 'Referral code copied to clipboard' });
                  }}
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
              className={`${activeTab === tab.id ? 'bg-purple-600 hover:bg-purple-700' : 'hover:bg-purple-50'} transition-all`}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
            >
              <tab.icon className="w-4 h-4 mr-2" />
              {tab.label}
            </Button>
          ))}
        </div>

        {/* Overview Tab */}
        <AnimatePresence mode="wait">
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
                            <p className={`text-lg md:text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>

              {/* Institute Referral Code Card */}
              {institute?.referralCode && (
                <Card className="bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200 md:block hidden">
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                          <Building2 className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Institute Referral Code</p>
                          <p className="text-xl font-bold text-purple-600">{institute.name}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="px-4 py-2 bg-white rounded-lg border border-purple-200 text-lg font-mono font-semibold text-purple-700">
                          {institute.referralCode}
                        </code>
                        <Button
                          variant="outline"
                          size="icon"
                          className="border-purple-300 hover:bg-purple-100"
                          onClick={() => {
                            navigator.clipboard.writeText(institute.referralCode);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                            toast({ title: 'Copied!', description: 'Referral code copied to clipboard' });
                          }}
                        >
                          {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                        </Button>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Share this code with students to let them join your institute
                    </p>
                  </CardContent>
                </Card>
              )}
              
              {/* Subject Progress Card */}
              {subjectsForProgress.length > 0 && (
                <Card className="border-purple-200 bg-gradient-to-r from-purple-50 to-white">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-purple-600" />
                      Subject Progress Overview
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Teacher's Teaching Progress */}
                      <div className="p-4 bg-white rounded-lg border">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium">Your Teaching Progress</span>
                          <Badge variant="outline">Syllabus Covered</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Go to "My Progress" tab to track your syllabus completion.
                        </p>
                      </div>
                      
                      {/* Average Student Progress */}
                      <div className="p-4 bg-white rounded-lg border">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium">Average Student Progress</span>
                          <Badge variant="outline">Class Average</Badge>
                        </div>
                        {classStudents.length > 0 ? (
                          (() => {
                            const avgProgress = classStudents.reduce((sum, student) => {
                              const progress = getStudentProgress(student.id);
                              return sum + getProgressPercentage(progress);
                            }, 0) / classStudents.length;
                            return (
                              <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                                    <div 
                                      className={`h-full rounded-full ${
                                        avgProgress >= 80 ? 'bg-green-500' :
                                        avgProgress >= 50 ? 'bg-yellow-500' :
                                        avgProgress >= 25 ? 'bg-orange-500' : 'bg-red-500'
                                      }`}
                                      style={{ width: `${avgProgress}%` }}
                                    />
                                  </div>
                                  <span className="text-lg font-bold">{Math.round(avgProgress)}%</span>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  Based on {classStudents.length} student{classStudents.length !== 1 ? 's' : ''}
                                </p>
                              </div>
                            );
                          })()
                        ) : (
                          <p className="text-sm text-muted-foreground">No students enrolled yet</p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
              
              {/* Recent Activity / Student Progress Cards */}
              {classStudents.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Student Progress Summary</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {classStudents.slice(0, 6).map((student) => {
                        const progress = getStudentProgress(student.id);
                        const percentage = getProgressPercentage(progress);
                        const stars = getStudentStars(student.id);
                        return (
                          <div key={student.id} className="p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center justify-between mb-2">
                              <span className="font-medium text-sm">{student.name}</span>
                              <span className="flex items-center gap-1 text-xs">
                                <span>⭐</span>
                                <span>{stars}</span>
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full ${
                                    percentage >= 80 ? 'bg-green-500' :
                                    percentage >= 50 ? 'bg-yellow-500' :
                                    percentage >= 25 ? 'bg-orange-500' : 'bg-red-500'
                                  }`}
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <span className="text-xs text-muted-foreground">{percentage}%</span>
                            </div>
                          </div>
                        );
                      })}
                      {classStudents.length > 6 && (
                        <div className="p-3 bg-gray-100 rounded-lg flex items-center justify-center">
                          <span className="text-sm text-muted-foreground">
                            +{classStudents.length - 6} more students
                          </span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Analytics Tab */}
        <AnimatePresence mode="wait">
          {activeTab === 'analytics' && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <ClassAnalytics
                classId={selectedClassId || ''}
                subjectId={selectedSubjectId || ''}
                instituteId={user?.instituteId}
                students={classStudents}
                tests={subjectTests}
                testMarks={allTestMarks}
                disciplineStars={allDisciplineStars}
                getClassName={getClassName}
                getSubjectName={getSubjectName}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* My Progress Tab - Teacher's syllabus completion */}
        <AnimatePresence mode="wait">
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
                Track what you've taught in {getClassName(selectedClassId || '')} - {getSubjectName(selectedSubjectId || '')}
              </p>
              
              {loadingSubjects ? (
                <Card>
                  <CardContent className="py-8 text-center">
                    <Loader2 className="w-8 h-8 mx-auto animate-spin text-gray-400 mb-4" />
                    <p className="text-muted-foreground">Loading syllabus...</p>
                  </CardContent>
                </Card>
              ) : subjectsForProgress.length > 0 ? (
                subjectsForProgress.map((subject) => (
                  <TeacherSyllabusProgress 
                    key={subject.id} 
                    subject={subject as any} 
                    syllabusAssigned={!!syllabusAssignment?.syllabusId}
                    instituteSubjectId={selectedSubjectId || undefined}
                  />
                ))
              ) : (
                <Card>
                  <CardContent className="py-8 text-center">
                    <BookOpen className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <p className="text-muted-foreground mb-2">
                      No syllabus assigned yet
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Go to Syllabus tab to load CBSE syllabus or create custom syllabus.
                    </p>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Syllabus Tab */}
        <AnimatePresence mode="wait">
          {activeTab === 'syllabus' && (
            <motion.div
              key="syllabus"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <SyllabusManager 
                preloadedPredefinedSubjects={predefinedSubjects}
                preloadedCustomSubjects={customSubjects}
                preloadedSyllabusAssignments={syllabusAssignmentsLocal}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Student Progress Tab */}
        <AnimatePresence mode="wait">
          {activeTab === 'studentProgress' && (
            <motion.div
              key="studentProgress"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <StudentProgressTracker
                students={classStudents}
                allProgress={allProgress}
                subject={subjectsForProgress[0] || null}
                taughtProgress={taughtProgress}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tests Tab */}
        <AnimatePresence mode="wait">
          {activeTab === 'tests' && (
            <motion.div
              key="tests"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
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
                    <Button onClick={handleAddTest} disabled={isLoading || !newTestName || !newTestMaxMarks} className="w-full md:w-auto">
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
            </motion.div>
          )}
        </AnimatePresence>

        {/* Homework Tab */}
        <AnimatePresence mode="wait">
          {activeTab === 'homework' && (
            <motion.div
              key="homework"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Create Announcement Form */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardList className="w-5 h-5 text-purple-600" />
                    Create Homework / Announcement
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Type</Label>
                        <select
                          className="w-full border rounded-md p-2"
                          value={newAnnouncement.type}
                          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, type: e.target.value as any })}
                        >
                          <option value="homework">📝 Homework</option>
                          <option value="message">📢 Message</option>
                          <option value="exam_notice">📋 Exam Notice</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label>Title</Label>
                        <Input
                          placeholder="Enter title..."
                          value={newAnnouncement.title}
                          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Due Date (Optional)</Label>
                        <Input
                          type="date"
                          value={newAnnouncement.dueDate}
                          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, dueDate: e.target.value })}
                          className="w-full"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Description</Label>
                      <textarea
                        className="w-full border rounded-md p-2 min-h-[100px]"
                        placeholder="Enter description..."
                        value={newAnnouncement.description}
                        onChange={(e) => setNewAnnouncement({ ...newAnnouncement, description: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Expiry Date (Optional - auto-hide after this date)</Label>
                        <Input
                          type="date"
                          value={newAnnouncement.expiryDate}
                          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, expiryDate: e.target.value })}
                          className="w-full"
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          onClick={handleCreateAnnouncement}
                          disabled={creatingAnnouncement || !newAnnouncement.title.trim() || !newAnnouncement.description.trim()}
                          className="w-full bg-purple-600 hover:bg-purple-700"
                        >
                          {creatingAnnouncement ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Creating...
                            </>
                          ) : (
                            <>
                              <Plus className="w-4 h-4 mr-2" />
                              Create {newAnnouncement.type === 'homework' ? 'Homework' : newAnnouncement.type === 'exam_notice' ? 'Exam Notice' : 'Message'}
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Announcements List */}
              {announcements.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center">
                    <ClipboardList className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <p className="text-muted-foreground">No homework or announcements yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Create your first announcement above</p>
                  </CardContent>
                </Card>
              ) : (
                announcements.map((announcement) => {
                  const completions = announcementCompletions[announcement.id] || [];
                  const completionPercentage = announcement.totalStudents > 0
                    ? Math.round((announcement.completionCount / announcement.totalStudents) * 100)
                    : 0;

                  return (
                    <Card key={announcement.id} className="overflow-hidden">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            {announcement.type === 'homework' && <span className="text-xl">📝</span>}
                            {announcement.type === 'message' && <span className="text-xl">📢</span>}
                            {announcement.type === 'exam_notice' && <span className="text-xl">📋</span>}
                            <div>
                              <CardTitle className="text-lg">{announcement.title}</CardTitle>
                              <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {new Date(announcement.createdAt).toLocaleDateString()}
                                </span>
                                {announcement.dueDate && (
                                  <span className="flex items-center gap-1 text-orange-600">
                                    <Clock className="w-3 h-3" />
                                    Due: {new Date(announcement.dueDate).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-red-500 hover:bg-red-50"
                            onClick={() => handleDeleteAnnouncement(announcement.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-gray-700 mb-4 whitespace-pre-wrap">{announcement.description}</p>

                        {/* Completion Stats */}
                        <div className="bg-gray-50 rounded-lg p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium">Student Completion</span>
                            <span className="text-sm text-muted-foreground">
                              {announcement.completionCount} / {announcement.totalStudents || classStudents.length} students
                            </span>
                          </div>
                          <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-green-500 rounded-full transition-all"
                              style={{ width: `${completionPercentage}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between mt-2">
                            <span className="text-xs text-muted-foreground">{completionPercentage}% completed</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs h-7"
                              onClick={() => setSelectedAnnouncement(selectedAnnouncement?.id === announcement.id ? null : announcement)}
                            >
                              {selectedAnnouncement?.id === announcement.id ? 'Hide Details' : 'View Details'}
                            </Button>
                          </div>

                          {/* Show completion details */}
                          {selectedAnnouncement?.id === announcement.id && completions.length > 0 && (
                            <div className="mt-3 border-t pt-3">
                              <p className="text-xs font-medium text-muted-foreground mb-2">Completed by:</p>
                              <div className="flex flex-wrap gap-2">
                                {completions.map((completion) => (
                                  <span
                                    key={completion.id}
                                    className="inline-flex items-center gap-1 bg-green-100 text-green-800 px-2 py-1 rounded-full text-xs"
                                  >
                                    <CheckCircle className="w-3 h-3" />
                                    {completion.studentName}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {selectedAnnouncement?.id === announcement.id && completions.length === 0 && (
                            <div className="mt-3 border-t pt-3">
                              <p className="text-xs text-muted-foreground">No students have marked this as done yet.</p>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Discipline Tab */}
        <AnimatePresence mode="wait">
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
                  {classStudents.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">No students</p>
                  ) : (
                    <div className="space-y-2">
                      {classStudents.map((student) => (
                        <div key={student.id} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
                          <div>
                            <p className="font-medium">{student.name}</p>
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
        </AnimatePresence>

        {/* Students Tab */}
        <AnimatePresence mode="wait">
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
                    Students ({classStudents.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {classStudents.length === 0 ? (
                    <div className="text-center py-8">
                      <p className="text-muted-foreground">No students in this class yet</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b">
                            <th className="text-left py-2 px-2 md:px-4">Name</th>
                            <th className="text-left py-2 px-2 md:px-4 hidden sm:table-cell">Username</th>
                            <th className="text-left py-2 px-2 md:px-4">Progress</th>
                            <th className="text-left py-2 px-2 md:px-4">Stars</th>
                            <th className="text-left py-2 px-2 md:px-4 hidden md:table-cell">Parent Phone</th>
                            <th className="text-left py-2 px-2 md:px-4">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {classStudents.map((student) => {
                            const progress = getStudentProgress(student.id);
                            const percentage = getProgressPercentage(progress);
                            return (
                              <tr key={student.id} className="border-b hover:bg-gray-50">
                                <td className="py-2 px-2 md:px-4">{student.name}</td>
                                <td className="py-2 px-2 md:px-4 hidden sm:table-cell">{student.username}</td>
                                <td className="py-2 px-2 md:px-4">
                                  <div className="flex items-center gap-2">
                                    <div className="w-12 md:w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                                      <div 
                                        className="h-full bg-purple-600 rounded-full"
                                        style={{ width: `${percentage}%` }}
                                      />
                                    </div>
                                    <span className="text-sm text-muted-foreground">{percentage}%</span>
                                  </div>
                                </td>
                                <td className="py-2 px-2 md:px-4">
                                  <span className="flex items-center gap-1">
                                    <span>⭐</span>
                                    <span>{getStudentStars(student.id)}</span>
                                  </span>
                                </td>
                                <td className="py-2 px-2 md:px-4 hidden md:table-cell">
                                  {student.parentPhone ? (
                                    <span className="text-sm">{student.parentPhone}</span>
                                    ) : (
                                    <span className="text-sm text-muted-foreground">-</span>
                                    )}
                                </td>
                                <td className="py-2 px-2 md:px-4">
                                  <div className="flex items-center gap-1 md:gap-2">
                                    <WhatsAppDropdown
                                      student={student}
                                      teacherName={user?.name || 'Teacher'}
                                      subjectName={selectedSubjectName}
                                      className2={selectedClassName}
                                      progressPercentage={percentage}
                                      taughtProgressPercentage={taughtProgress?.overallProgress || 0}
                                      instituteName={institute?.name}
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
                                      className="gap-1"
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      <span className="hidden md:inline">Password</span>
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
                  ? 'text-purple-600' 
                  : 'text-gray-500'
              }`}
            >
              <tab.icon className={`w-5 h-5 ${activeTab === tab.id ? 'text-purple-600' : ''}`} />
              <span className="text-[10px] mt-1 font-medium">{tab.shortLabel}</span>
              {activeTab === tab.id && (
                <motion.div 
                  layoutId="activeTab"
                  className="absolute -bottom-0 w-12 h-0.5 bg-purple-600 rounded-full"
                />
              )}
            </button>
          ))}
          
          {/* More Menu */}
          <div className="relative">
            <button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className={`flex flex-col items-center justify-center py-2 px-3 min-w-[60px] transition-colors ${
                moreTabs.some(t => t.id === activeTab) ? 'text-purple-600' : 'text-gray-500'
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
                  className="absolute bottom-full right-0 mb-2 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden min-w-[160px]"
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
                          ? 'bg-purple-50 text-purple-600' 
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
              <KeyRound className="w-5 h-5 text-purple-600" />
              Change Student Password
            </DialogTitle>
            <DialogDescription>
              Change password for <strong>{selectedStudent?.name}</strong> ({selectedStudent?.username})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">Password must be at least 4 characters</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPasswordDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleChangePassword} 
              disabled={changingPassword || !newPassword.trim() || newPassword.length < 4}
              className="bg-purple-600 hover:bg-purple-700"
            >
              {changingPassword ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Updating...
                </>
              ) : (
                'Update Password'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
