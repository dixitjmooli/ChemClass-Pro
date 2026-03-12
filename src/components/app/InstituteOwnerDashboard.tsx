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
  updateInstitute, 
  createUser, 
  deleteUser,
  subscribeToAllTeachers,
  subscribeToAllStudents,
  updateUserPassword,
  createInstituteOwnerAnnouncement,
  Announcement
} from '@/lib/firebase-service';
import { InstituteTeacherProgress } from '@/components/app/InstituteTeacherProgress';
import { FeeCollection } from '@/components/app/FeeCollection';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Building2,
  Users,
  User,
  GraduationCap,
  BookOpen,
  Plus,
  X,
  Copy,
  Check,
  Trash2,
  Loader2,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  KeyRound,
  Eye,
  EyeOff,
  Megaphone,
  Send,
  MessageSquare,
  FileWarning,
  Calendar,
  DollarSign,
  Home,
  Menu,
  MoreHorizontal
} from 'lucide-react';

// Standard CBSE Classes
const CBSE_CLASSES = [6, 7, 8, 9, 10, 11, 12];

// Streams for Class 11 and 12
const STREAMS = ['Science', 'Commerce', 'Arts'];

// Subjects by class and stream
const SUBJECTS_BY_CLASS: Record<number, string[]> = {
  6: ['Mathematics', 'Science', 'Social Science', 'English', 'Hindi'],
  7: ['Mathematics', 'Science', 'Social Science', 'English', 'Hindi'],
  8: ['Mathematics', 'Science', 'Social Science', 'English', 'Hindi'],
  9: ['Mathematics', 'Science', 'Social Science', 'English', 'Hindi'],
  10: ['Mathematics', 'Science', 'Social Science', 'English', 'Hindi'],
  11: [], // Depends on stream
  12: [], // Depends on stream
};

const SUBJECTS_BY_STREAM: Record<string, string[]> = {
  'Science': ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English'],
  'Commerce': ['Accountancy', 'Business Studies', 'Economics', 'English'],
  'Arts': ['History', 'Political Science', 'Geography', 'Psychology', 'English'],
};

// Class entry structure for created classes
interface ClassEntry {
  id: string;
  classNumber: number;
  stream: string | null;
  subjectName: string;
  nickname: string | null;
  name: string; // Display name like "Physics (Class 11 Science)"
  teacherId: string | null;
  teacherName?: string;
}

export function InstituteOwnerDashboard() {
  const { user } = useAuthStore();
  const { 
    institute, 
    setInstitute,
    allTeachers,
    allStudents,
    setAllTeachers,
    setAllStudents
  } = useAppStore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'overview' | 'teacherProgress' | 'teachers' | 'classes' | 'students' | 'announcements'>('overview');
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Announcement form state
  const [newAnnouncement, setNewAnnouncement] = useState<{
    targetAudience: 'all_teachers' | 'specific_teachers' | 'class_students';
    targetTeacherIds: string[];
    targetClassIds: string[];
    type: 'message' | 'exam_notice';
    title: string;
    description: string;
    expiryDate: string;
  }>({
    targetAudience: 'all_teachers',
    targetTeacherIds: [],
    targetClassIds: [],
    type: 'message',
    title: '',
    description: '',
    expiryDate: ''
  });
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  // Confirmation dialog state
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'class' | 'teacher' | null;
    id: string;
    name: string;
  }>({ type: null, id: '', name: '' });

  // Teacher form states
  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [newTeacherPassword, setNewTeacherPassword] = useState('');
  
  // Password change dialog state
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<{ id: string; name: string; email: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Class creation step-based form
  const [classStep, setClassStep] = useState<1 | 2 | 3>(1);
  const [selectedClassNumber, setSelectedClassNumber] = useState<string>('');
  const [selectedStream, setSelectedStream] = useState<string>('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [classNickname, setClassNickname] = useState<string>('');
  // Teacher assignment per subject: { subjectName: teacherId }
  const [subjectTeacherAssignments, setSubjectTeacherAssignments] = useState<Record<string, string>>({});

  useEffect(() => {
    if (institute) {
      const unsubTeachers = subscribeToAllTeachers((teachers) => {
        setAllTeachers(teachers);
      }, institute.id);
      
      const unsubStudents = subscribeToAllStudents((students) => {
        setAllStudents(students);
      }, institute.id);

      return () => {
        unsubTeachers();
        unsubStudents();
      };
    }
  }, [institute]);

  const copyReferralCode = () => {
    if (institute?.referralCode) {
      navigator.clipboard.writeText(institute.referralCode);
      setCopied(true);
      toast({ title: 'Copied!', description: 'Referral code copied to clipboard' });
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Get available subjects based on selected class and stream
  const getAvailableSubjects = () => {
    if (!selectedClassNumber) return [];
    const classNum = parseInt(selectedClassNumber);
    
    if ((classNum === 11 || classNum === 12) && selectedStream) {
      return SUBJECTS_BY_STREAM[selectedStream] || [];
    }
    
    return SUBJECTS_BY_CLASS[classNum] || [];
  };

  // Toggle subject selection
  const toggleSubject = (subject: string) => {
    if (selectedSubjects.includes(subject)) {
      setSelectedSubjects(selectedSubjects.filter(s => s !== subject));
    } else {
      setSelectedSubjects([...selectedSubjects, subject]);
    }
  };

  // Reset class form
  const resetClassForm = () => {
    setClassStep(1);
    setSelectedClassNumber('');
    setSelectedStream('');
    setSelectedSubjects([]);
    setClassNickname('');
    setSubjectTeacherAssignments({});
  };

  // Add teacher (simplified - no assignments)
  const addTeacher = async () => {
    if (!institute || !newTeacherName || !newTeacherEmail || !newTeacherPassword) {
      toast({ title: 'Error', description: 'Fill all fields', variant: 'destructive' });
      return;
    }

    setIsLoading(true);
    try {
      await createUser(
        newTeacherName,
        newTeacherEmail,
        newTeacherEmail.split('@')[0],
        newTeacherPassword,
        'teacher',
        {
          instituteId: institute.id,
          assignments: [] // No assignments initially
        }
      );
      setNewTeacherName('');
      setNewTeacherEmail('');
      setNewTeacherPassword('');
      toast({ title: 'Teacher Added', description: `${newTeacherName} has been added` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const removeTeacher = async (teacherId: string, teacherName: string) => {
    setDeleteConfirm({ type: 'teacher', id: teacherId, name: teacherName });
  };

  const confirmRemoveTeacher = async () => {
    if (deleteConfirm.type !== 'teacher') return;
    
    try {
      await deleteUser(deleteConfirm.id);
      toast({ title: 'Teacher Removed', description: `${deleteConfirm.name} has been removed` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setDeleteConfirm({ type: null, id: '', name: '' });
    }
  };

  // Handle password change for teacher
  const handleOpenPasswordDialog = (teacher: { id: string; name: string; email: string }) => {
    setSelectedTeacher(teacher);
    setNewPassword('');
    setShowPasswordDialog(true);
  };

  const handleChangePassword = async () => {
    if (!selectedTeacher || !newPassword.trim()) {
      toast({ title: 'Error', description: 'Please enter a new password', variant: 'destructive' });
      return;
    }
    
    if (newPassword.length < 4) {
      toast({ title: 'Error', description: 'Password must be at least 4 characters', variant: 'destructive' });
      return;
    }
    
    setChangingPassword(true);
    try {
      await updateUserPassword(selectedTeacher.id, newPassword);
      toast({ 
        title: 'Password Updated', 
        description: `Password changed for ${selectedTeacher.name}` 
      });
      setShowPasswordDialog(false);
      setSelectedTeacher(null);
      setNewPassword('');
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setChangingPassword(false);
    }
  };

  // Create classes with subjects and assign teachers
  const createClasses = async () => {
    if (!institute || selectedSubjects.length === 0) {
      toast({ title: 'Error', description: 'Select at least one subject', variant: 'destructive' });
      return;
    }

    // Check all subjects have teachers assigned
    const unassignedSubjects = selectedSubjects.filter(s => !subjectTeacherAssignments[s]);
    if (unassignedSubjects.length > 0) {
      toast({ title: 'Error', description: `Assign teachers to: ${unassignedSubjects.join(', ')}`, variant: 'destructive' });
      return;
    }

    if (allTeachers.length === 0) {
      toast({ title: 'Error', description: 'Create teachers first before assigning classes', variant: 'destructive' });
      return;
    }

    setIsLoading(true);
    try {
      const classNum = parseInt(selectedClassNumber);
      const newClasses: ClassEntry[] = [];
      const newSubjects: { id: string; name: string; subjectName: string; classNumber: number; stream: string | null; classIds: string[] }[] = [];
      
      for (const subject of selectedSubjects) {
        const classId = `class_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const subjectId = `subject_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const teacherId = subjectTeacherAssignments[subject];
        const teacher = allTeachers.find(t => t.id === teacherId);
        
        // Build display name
        let displayName = classNickname || (selectedStream ? `${classNum} ${selectedStream}` : `${classNum}`);
        displayName = `${subject} (${displayName})`;
        
        newClasses.push({
          id: classId,
          classNumber: classNum,
          stream: selectedStream || null,
          subjectName: subject,
          nickname: classNickname || null,
          name: displayName,
          teacherId: teacherId,
          teacherName: teacher?.name || null
        });
        
        newSubjects.push({
          id: subjectId,
          name: displayName,
          subjectName: subject,
          classNumber: classNum,
          stream: selectedStream || null,
          classIds: [classId]
        });
        
        // Update teacher assignments in Firebase
        if (teacherId && teacher) {
          const currentAssignments = teacher.assignments || [];
          const updatedAssignments = [...currentAssignments, { classId, subjectId }];
          const { updateDoc, doc } = await import('firebase/firestore');
          const { db } = await import('@/lib/firebase');
          await updateDoc(doc(db, 'users', teacherId), {
            assignments: updatedAssignments
          });
        }
      }
      
      // Update institute with new classes and subjects
      const updatedClasses = [...(institute.classes || []), ...newClasses];
      const updatedSubjects = [...(institute.subjects || []), ...newSubjects];
      
      await updateInstitute(institute.id, { 
        classes: updatedClasses, 
        subjects: updatedSubjects 
      });
      setInstitute({ ...institute, classes: updatedClasses, subjects: updatedSubjects });
      
      toast({ 
        title: 'Classes Created', 
        description: `Created ${selectedSubjects.length} class-subject combinations` 
      });
      
      resetClassForm();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  // Remove a class
  const removeClass = async (classId: string, className: string) => {
    if (!institute) return;
    
    // Check if any students are in this class
    const studentsInClass = allStudents.filter(s => s.classId === classId);
    if (studentsInClass.length > 0) {
      toast({ 
        title: 'Cannot Remove', 
        description: `${studentsInClass.length} student(s) are in this class`, 
        variant: 'destructive' 
      });
      return;
    }
    
    setDeleteConfirm({ type: 'class', id: classId, name: className });
  };

  const confirmRemoveClass = async () => {
    if (!institute || deleteConfirm.type !== 'class') return;
    
    const updatedClasses = institute.classes.filter(c => c.id !== deleteConfirm.id);
    const updatedSubjects = institute.subjects.filter(s => !s.classIds.includes(deleteConfirm.id));
    
    try {
      await updateInstitute(institute.id, { classes: updatedClasses, subjects: updatedSubjects });
      setInstitute({ ...institute, classes: updatedClasses, subjects: updatedSubjects });
      toast({ title: 'Class Removed', description: `${deleteConfirm.name} has been removed` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setDeleteConfirm({ type: null, id: '', name: '' });
    }
  };

  // Handle sending announcement
  const handleSendAnnouncement = async () => {
    if (!user || !institute) return;
    
    if (!newAnnouncement.title.trim() || !newAnnouncement.description.trim()) {
      toast({ title: 'Error', description: 'Please fill in title and description', variant: 'destructive' });
      return;
    }

    if (newAnnouncement.targetAudience === 'specific_teachers' && newAnnouncement.targetTeacherIds.length === 0) {
      toast({ title: 'Error', description: 'Please select at least one teacher', variant: 'destructive' });
      return;
    }

    if (newAnnouncement.targetAudience === 'class_students' && newAnnouncement.targetClassIds.length === 0) {
      toast({ title: 'Error', description: 'Please select at least one class', variant: 'destructive' });
      return;
    }

    setSendingAnnouncement(true);
    try {
      await createInstituteOwnerAnnouncement(user.id, institute.id, {
        targetAudience: newAnnouncement.targetAudience,
        targetTeacherIds: newAnnouncement.targetTeacherIds.length > 0 ? newAnnouncement.targetTeacherIds : undefined,
        targetClassIds: newAnnouncement.targetClassIds.length > 0 ? newAnnouncement.targetClassIds : undefined,
        type: newAnnouncement.type,
        title: newAnnouncement.title,
        description: newAnnouncement.description,
        expiryDate: newAnnouncement.expiryDate ? new Date(newAnnouncement.expiryDate) : undefined
      });

      toast({ 
        title: 'Announcement Sent!', 
        description: `Your ${newAnnouncement.type === 'message' ? 'message' : 'exam notice'} has been sent successfully` 
      });

      // Reset form
      setNewAnnouncement({
        targetAudience: 'all_teachers',
        targetTeacherIds: [],
        targetClassIds: [],
        type: 'message',
        title: '',
        description: '',
        expiryDate: ''
      });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSendingAnnouncement(false);
    }
  };

  const getClassName = (classId: string) => {
    return institute?.classes.find(c => c.id === classId)?.name || classId;
  };

  const getSubjectName = (subjectId: string) => {
    return institute?.subjects.find(s => s.id === subjectId)?.name || subjectId;
  };

  // Get unique class names for display (combine subject entries)
  const getUniqueClassGroups = () => {
    if (!institute?.classes) return [];
    
    const groups: Record<string, { 
      displayName: string; 
      classNumber: number;
      stream: string | null;
      subjects: { id: string; name: string; subjectName: string; teacherName?: string }[] 
    }> = {};
    
    institute.classes.forEach((cls: any) => {
      const groupKey = cls.nickname || (cls.stream ? `${cls.classNumber} ${cls.stream}` : `${cls.classNumber}`);
      
      if (!groups[groupKey]) {
        groups[groupKey] = {
          displayName: groupKey,
          classNumber: cls.classNumber,
          stream: cls.stream,
          subjects: []
        };
      }
      
      groups[groupKey].subjects.push({
        id: cls.id,
        name: cls.name,
        subjectName: cls.subjectName || cls.name.split(' (')[0],
        teacherName: cls.teacherName
      });
    });
    
    return Object.values(groups);
  };

  // All tabs for navigation
  const allTabs = [
    { id: 'overview', label: 'Overview', icon: Home, shortLabel: 'Home' },
    { id: 'teacherProgress', label: 'Progress', icon: TrendingUp, shortLabel: 'Progress' },
    { id: 'teachers', label: 'Teachers', icon: Users, shortLabel: 'Teachers' },
    { id: 'classes', label: 'Classes', icon: BookOpen, shortLabel: 'Classes' },
    { id: 'students', label: 'Students', icon: GraduationCap, shortLabel: 'Students' },
    { id: 'fees', label: 'Fees', icon: DollarSign, shortLabel: 'Fees' },
    { id: 'announcements', label: 'Announce', icon: Megaphone, shortLabel: 'Announce' },
  ];

  // Primary tabs for bottom nav (mobile)
  const primaryTabs = allTabs.slice(0, 4);
  const moreTabs = allTabs.slice(4);

  // Stats data for compact pills
  const statsData = [
    { label: 'Students', value: allStudents.length, icon: GraduationCap, color: 'text-purple-600', bgColor: 'bg-purple-100' },
    { label: 'Teachers', value: allTeachers.length, icon: Users, color: 'text-blue-600', bgColor: 'bg-blue-100' },
    { label: 'Classes', value: getUniqueClassGroups().length, icon: BookOpen, color: 'text-green-600', bgColor: 'bg-green-100' },
    { label: 'Subjects', value: institute?.classes?.length || 0, icon: BookOpen, color: 'text-orange-600', bgColor: 'bg-orange-100' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-purple-50/30 pb-20 md:pb-6">
      {/* Modern Header - Compact on Mobile */}
      <div className="sticky top-0 z-40 bg-white/80 backdrop-blur-lg border-b border-purple-100">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-3 md:py-4">
          <div className="flex items-center justify-between gap-3">
            {/* Left - Title */}
            <div className="flex-1 min-w-0">
              <h1 className="text-lg md:text-2xl font-bold text-gray-900 truncate">
                {institute?.name || 'Institute'}
              </h1>
              <p className="text-xs md:text-sm text-muted-foreground hidden sm:block">
                Manage your institute, teachers, and students
              </p>
            </div>
            
            {/* Right - Referral Code (Compact) */}
            {institute && (
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex items-center gap-2 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-full px-3 py-1.5 md:px-4 md:py-2 shadow-lg shadow-purple-200"
              >
                <KeyRound className="w-3.5 h-3.5 md:w-4 md:h-4 opacity-80" />
                <span className="text-sm md:text-lg font-bold tracking-wide">{institute.referralCode}</span>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-6 w-6 md:h-8 md:w-8 p-0 text-white hover:bg-white/20 rounded-full" 
                  onClick={copyReferralCode}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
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
        {activeTab === 'overview' && (
          <div className="space-y-4">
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
            </div>

            {/* Quick Actions - Mobile Friendly */}
            <Card className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-0 shadow-lg">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm md:text-base font-medium">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
                  <Button 
                    variant="secondary" 
                    className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                    onClick={() => setActiveTab('teachers')}
                  >
                    <Users className="w-4 h-4" />
                    <span className="text-xs">Add Teacher</span>
                  </Button>
                  <Button 
                    variant="secondary" 
                    className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                    onClick={() => setActiveTab('classes')}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span className="text-xs">Add Class</span>
                  </Button>
                  <Button 
                    variant="secondary" 
                    className="h-auto py-2 md:py-3 flex-col gap-1 bg-white/10 hover:bg-white/20 text-white border-0"
                    onClick={() => setActiveTab('students')}
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span className="text-xs">View Students</span>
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
          </div>
        )}

        {/* Teacher Progress Tab */}
        {activeTab === 'teacherProgress' && institute && (
          <InstituteTeacherProgress 
            instituteId={institute.id} 
            subjects={institute.subjects} 
          />
        )}

        {/* Teachers Tab */}
        {activeTab === 'teachers' && (
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Users className="w-5 h-5 text-purple-600" />
                Manage Teachers
              </CardTitle>
              <p className="text-sm text-muted-foreground">Create teachers first, then assign them to classes</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add Teacher Form */}
              <div className="bg-gradient-to-r from-purple-50 to-indigo-50 p-3 md:p-4 rounded-xl border border-purple-100">
                <h4 className="font-medium mb-3 text-sm md:text-base">Add New Teacher</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-3">
                  <Input
                    placeholder="Name"
                    value={newTeacherName}
                    onChange={(e) => setNewTeacherName(e.target.value)}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Email"
                    type="email"
                    value={newTeacherEmail}
                    onChange={(e) => setNewTeacherEmail(e.target.value)}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Password"
                    type="password"
                    value={newTeacherPassword}
                    onChange={(e) => setNewTeacherPassword(e.target.value)}
                    className="bg-white"
                  />
                </div>
                <Button 
                  className="mt-3 w-full md:w-auto bg-purple-600 hover:bg-purple-700" 
                  disabled={isLoading || !newTeacherName || !newTeacherEmail || !newTeacherPassword}
                >
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                  Add Teacher
                </Button>
              </div>

              {/* Teachers List - Card Style */}
              <div className="space-y-2">
                {allTeachers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p>No teachers added yet</p>
                    <p className="text-xs">Add teachers first before creating classes</p>
                  </div>
                ) : (
                  allTeachers.map((teacher) => {
                    const assignmentsFromUser = teacher.assignments || [];
                    const assignmentsFromInstitute = (institute?.classes || [])
                      .filter((cls: any) => cls.teacherId === teacher.id)
                      .map((cls: any) => {
                        const subject = institute?.subjects.find((s: any) => s.classIds?.includes(cls.id));
                        return { classId: cls.id, subjectId: subject?.id || '' };
                      });
                    
                    const allAssignments = [...assignmentsFromUser];
                    assignmentsFromInstitute.forEach((a: any) => {
                      if (!allAssignments.some(existing => existing.classId === a.classId && existing.subjectId === a.subjectId)) {
                        allAssignments.push(a);
                      }
                    });
                    
                    return (
                      <motion.div 
                        key={teacher.id} 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="bg-white p-3 md:p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center text-white font-bold">
                              {teacher.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-medium">{teacher.name}</p>
                              <p className="text-xs text-muted-foreground">{teacher.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-purple-500 hover:text-purple-700 hover:bg-purple-50"
                              onClick={() => handleOpenPasswordDialog({ id: teacher.id, name: teacher.name, email: teacher.email || '' })}
                            >
                              <KeyRound className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => removeTeacher(teacher.id, teacher.name)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {allAssignments.length > 0 ? (
                            allAssignments.map((a, index) => (
                              <Badge key={index} variant="secondary" className="text-xs bg-purple-100 text-purple-700">
                                {getClassName(a.classId)} - {getSubjectName(a.subjectId)}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">No classes assigned yet</span>
                          )}
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Classes Tab */}
        {activeTab === 'classes' && (
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <GraduationCap className="w-5 h-5 text-purple-600" />
                Manage Classes
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Select class → Select subjects → Assign teacher
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Existing Classes */}
              <div className="space-y-3">
                <h4 className="font-medium text-sm text-muted-foreground">Created Classes:</h4>
                {getUniqueClassGroups().length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground">
                    <BookOpen className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p>No classes created yet</p>
                  </div>
                ) : (
                  getUniqueClassGroups().map((group) => (
                    <div key={group.displayName} className="border border-gray-100 rounded-xl p-3 md:p-4 bg-gradient-to-r from-gray-50 to-white">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-semibold text-sm md:text-base">{group.displayName}</h4>
                        <Badge variant="outline" className="text-xs">Class {group.classNumber}{group.stream ? ` ${group.stream}` : ''}</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {group.subjects.map((subj) => (
                          <div key={subj.id} className="bg-white p-2.5 rounded-lg border border-gray-100 flex items-center justify-between shadow-sm">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{subj.subjectName}</p>
                              {subj.teacherName && (
                                <p className="text-xs text-muted-foreground truncate">Teacher: {subj.teacherName}</p>
                              )}
                            </div>
                            <X 
                              className="w-4 h-4 cursor-pointer hover:text-red-500 flex-shrink-0 ml-2" 
                              onClick={() => removeClass(subj.id, subj.name)} 
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
              
              {/* Step-based Class Creation */}
              <div className="border border-purple-100 rounded-xl p-3 md:p-4 bg-gradient-to-r from-blue-50 to-purple-50">
                <h4 className="font-medium mb-4 text-sm md:text-base">Create New Classes</h4>
                
                {/* Step Indicators */}
                <div className="flex items-center gap-1 md:gap-2 mb-4">
                  {[1, 2, 3].map((step) => (
                    <div key={step} className="flex items-center">
                      <div className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center text-xs md:text-sm font-medium transition-colors ${
                        classStep >= step ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-600'
                      }`}>
                        {step}
                      </div>
                      {step < 3 && <div className={`w-8 md:w-12 h-0.5 md:h-1 transition-colors ${classStep > step ? 'bg-purple-600' : 'bg-gray-200'}`} />}
                    </div>
                  ))}
                </div>
                
                <div className="text-xs md:text-sm text-muted-foreground mb-4">
                  Step {classStep}: {classStep === 1 ? 'Select Class & Subjects' : classStep === 2 ? 'Optional Nickname' : 'Assign Teacher'}
                </div>
                
                {/* Step 1 */}
                {classStep === 1 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                      <div className="space-y-2">
                        <Label className="text-sm">Select Class *</Label>
                        <Select value={selectedClassNumber} onValueChange={(v) => { setSelectedClassNumber(v); setSelectedStream(''); setSelectedSubjects([]); }}>
                          <SelectTrigger className="bg-white">
                            <SelectValue placeholder="Select class..." />
                          </SelectTrigger>
                          <SelectContent>
                            {CBSE_CLASSES.map((c) => (
                              <SelectItem key={c} value={c.toString()}>Class {c}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm">Stream {parseInt(selectedClassNumber) >= 11 ? '*' : ''}</Label>
                        <Select 
                          value={selectedStream} 
                          onValueChange={(v) => { setSelectedStream(v); setSelectedSubjects([]); }}
                          disabled={!selectedClassNumber || (parseInt(selectedClassNumber) < 11)}
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue placeholder={parseInt(selectedClassNumber) >= 11 ? "Select stream..." : "Not applicable"} />
                          </SelectTrigger>
                          <SelectContent>
                            {STREAMS.map((s) => (
                              <SelectItem key={s} value={s}>{s}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    {getAvailableSubjects().length > 0 && (
                      <div className="space-y-2">
                        <Label className="text-sm">Select Subjects *</Label>
                        <div className="flex flex-wrap gap-2">
                          {getAvailableSubjects().map((subject) => (
                            <Badge
                              key={subject}
                              variant={selectedSubjects.includes(subject) ? "default" : "outline"}
                              className={`cursor-pointer px-3 py-1.5 text-xs md:text-sm transition-all ${
                                selectedSubjects.includes(subject) 
                                  ? 'bg-purple-600 hover:bg-purple-700' 
                                  : 'hover:bg-purple-100 bg-white'
                              }`}
                              onClick={() => toggleSubject(subject)}
                            >
                              {subject}
                              {selectedSubjects.includes(subject) && <Check className="w-3 h-3 ml-1" />}
                            </Badge>
                          ))}
                        </div>
                        {selectedSubjects.length > 0 && (
                          <p className="text-xs text-green-600">{selectedSubjects.length} subject(s) selected</p>
                        )}
                      </div>
                    )}
                    
                    <Button 
                      className="w-full md:w-auto bg-purple-600 hover:bg-purple-700"
                      onClick={() => setClassStep(2)} 
                      disabled={!selectedClassNumber || selectedSubjects.length === 0 || (parseInt(selectedClassNumber) >= 11 && !selectedStream)}
                    >
                      Next: Add Nickname
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                )}
                
                {/* Step 2 */}
                {classStep === 2 && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-sm">Class Nickname (Optional)</Label>
                      <Input
                        placeholder="e.g., Section A, Batch 2024"
                        value={classNickname}
                        onChange={(e) => setClassNickname(e.target.value)}
                        className="bg-white"
                      />
                      <p className="text-xs text-muted-foreground">
                        Preview: {classNickname || (selectedStream ? `Class ${selectedClassNumber} ${selectedStream}` : `Class ${selectedClassNumber}`)}
                      </p>
                    </div>
                    
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setClassStep(1)} className="flex-1 md:flex-none">
                        <ChevronLeft className="w-4 h-4 mr-2" />
                        Back
                      </Button>
                      <Button onClick={() => setClassStep(3)} className="flex-1 md:flex-none bg-purple-600 hover:bg-purple-700">
                        Next: Assign Teacher
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                  </div>
                )}
                
                {/* Step 3 */}
                {classStep === 3 && (
                  <div className="space-y-4">
                    {allTeachers.length === 0 ? (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                        <p className="text-amber-800 font-medium text-sm">No teachers available</p>
                        <p className="text-xs text-amber-600 mb-3">Create teachers first in the Teachers tab</p>
                        <Button variant="outline" size="sm" onClick={() => setActiveTab('teachers')}>
                          Go to Teachers Tab
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <Label className="text-red-600 text-sm">Assign Teacher to Each Subject (Required)</Label>
                        {selectedSubjects.map((subject) => (
                          <div key={subject} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-white rounded-lg border">
                            <div className="flex-1">
                              <p className="font-medium text-sm">{subject}</p>
                              <p className="text-xs text-muted-foreground">
                                {selectedStream ? `Class ${selectedClassNumber} ${selectedStream}` : `Class ${selectedClassNumber}`}
                                {classNickname && ` (${classNickname})`}
                              </p>
                            </div>
                            <Select 
                              value={subjectTeacherAssignments[subject] || ''} 
                              onValueChange={(teacherId) => {
                                setSubjectTeacherAssignments({
                                  ...subjectTeacherAssignments,
                                  [subject]: teacherId
                                });
                              }}
                            >
                              <SelectTrigger className="w-full sm:w-48">
                                <SelectValue placeholder="Select teacher *" />
                              </SelectTrigger>
                              <SelectContent>
                                {allTeachers.map((teacher) => (
                                  <SelectItem key={teacher.id} value={teacher.id}>{teacher.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ))}
                      </div>
                    )}
                    
                    {allTeachers.length > 0 && (
                      <>
                        <div className="bg-white p-3 md:p-4 rounded-lg border">
                          <h5 className="font-medium mb-2 text-sm">Summary:</h5>
                          <p className="text-sm">Class: <strong>{selectedStream ? `Class ${selectedClassNumber} ${selectedStream}` : `Class ${selectedClassNumber}`}</strong></p>
                          <p className="text-sm">Nickname: <strong>{classNickname || 'None'}</strong></p>
                        </div>
                        
                        <div className="flex gap-2">
                          <Button variant="outline" onClick={() => setClassStep(2)} className="flex-1">
                            <ChevronLeft className="w-4 h-4 mr-2" />
                            Back
                          </Button>
                          <Button 
                            onClick={createClasses} 
                            disabled={isLoading || selectedSubjects.some(s => !subjectTeacherAssignments[s])}
                            className="flex-1 bg-purple-600 hover:bg-purple-700"
                          >
                            {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                            Create Classes
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Students Tab */}
        {activeTab === 'students' && (
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <GraduationCap className="w-5 h-5 text-purple-600" />
                All Students ({allStudents.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {allStudents.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <GraduationCap className="w-12 h-12 mx-auto mb-2 opacity-30" />
                  <p>No students registered yet</p>
                  <p className="text-xs mt-1">Share referral code: <strong className="text-purple-600">{institute?.referralCode}</strong></p>
                </div>
              ) : (
                <div className="space-y-2">
                  {allStudents.map((student) => (
                    <motion.div 
                      key={student.id} 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-500 to-emerald-500 flex items-center justify-center text-white font-bold text-sm">
                          {student.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{student.name}</p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {getClassName(student.classId || '')}
                            </Badge>
                            {student.parentPhone && (
                              <span className="truncate">{student.parentPhone}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Fees Tab */}
        {activeTab === 'fees' && institute && (
          <FeeCollection
            ownerId={institute.id}
            ownerType="institute"
            classes={institute.classes || []}
            students={allStudents.map(s => ({
              id: s.id,
              name: s.name,
              classId: s.classId || '',
              className: getClassName(s.classId || ''),
              parentPhone: s.parentPhone
            }))}
          />
        )}

        {/* Announcements Tab */}
        {activeTab === 'announcements' && (
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Megaphone className="w-5 h-5 text-purple-600" />
                Send Announcement
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-sm">Target Audience</Label>
                  <Select 
                    value={newAnnouncement.targetAudience} 
                    onValueChange={(v) => setNewAnnouncement({...newAnnouncement, targetAudience: v as any, targetTeacherIds: [], targetClassIds: []})}
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all_teachers">All Teachers</SelectItem>
                      <SelectItem value="specific_teachers">Specific Teachers</SelectItem>
                      <SelectItem value="class_students">Class Students</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm">Type</Label>
                  <Select 
                    value={newAnnouncement.type} 
                    onValueChange={(v) => setNewAnnouncement({...newAnnouncement, type: v as any})}
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="message">Message</SelectItem>
                      <SelectItem value="exam_notice">Exam Notice</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Title *</Label>
                <Input
                  placeholder="Announcement title..."
                  value={newAnnouncement.title}
                  onChange={(e) => setNewAnnouncement({...newAnnouncement, title: e.target.value})}
                  className="bg-white"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Description *</Label>
                <textarea
                  placeholder="Write your announcement..."
                  value={newAnnouncement.description}
                  onChange={(e) => setNewAnnouncement({...newAnnouncement, description: e.target.value})}
                  className="w-full min-h-[100px] p-3 border rounded-lg bg-white text-sm resize-none"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Expiry Date (Optional)</Label>
                <Input
                  type="date"
                  value={newAnnouncement.expiryDate}
                  onChange={(e) => setNewAnnouncement({...newAnnouncement, expiryDate: e.target.value})}
                  className="bg-white"
                />
              </div>

              <Button 
                className="w-full bg-purple-600 hover:bg-purple-700"
                onClick={handleSendAnnouncement}
                disabled={sendingAnnouncement || !newAnnouncement.title.trim() || !newAnnouncement.description.trim()}
              >
                {sendingAnnouncement ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Send Announcement
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50 safe-area-pb">
        <div className="flex items-center justify-around py-1">
          {primaryTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex flex-col items-center justify-center py-2 px-3 min-w-[60px] transition-colors ${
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
                  className="absolute bottom-full right-0 mb-2 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden min-w-[140px]"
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

      {/* Confirmation Dialog */}
      <AlertDialog open={!!deleteConfirm.type} onOpenChange={() => setDeleteConfirm({ type: null, id: '', name: '' })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove {deleteConfirm.name}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={deleteConfirm.type === 'teacher' ? confirmRemoveTeacher : confirmRemoveClass}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Password Change Dialog */}
      <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-purple-600" />
              Change Password
            </DialogTitle>
            <DialogDescription>
              Change password for <strong>{selectedTeacher?.name}</strong>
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
            <Button onClick={handleChangePassword} disabled={changingPassword || newPassword.length < 4} className="bg-purple-600 hover:bg-purple-700">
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
