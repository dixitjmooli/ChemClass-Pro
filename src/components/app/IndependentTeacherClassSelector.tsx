'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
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
import { useAuthStore, useAppStore } from '@/lib/store';
import { 
  subscribeToAllStudents,
  updateIndependentTeacher,
  TaughtProgress,
  subscribeToAllTaughtProgressForTeacher,
  getSubjects,
  Subject
} from '@/lib/firebase-service';
import { TeachingPlanner } from '@/components/app/TeachingPlanner';
import { useToast } from '@/hooks/use-toast';
import { 
  BookOpen, 
  ChevronRight, 
  Users,
  GraduationCap,
  Loader2,
  CheckCircle2,
  Plus,
  KeyRound,
  X,
  Check,
  Trash2,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  TrendingUp,
  AlertCircle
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

interface ClassSubjectAssignment {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
}

interface IndependentTeacherClassSelectorProps {
  onSelect: (assignment: ClassSubjectAssignment) => void;
}

export function IndependentTeacherClassSelector({ onSelect }: IndependentTeacherClassSelectorProps) {
  const { user, updateUser } = useAuthStore();
  const { 
    allStudents,
    setAllStudents
  } = useAppStore();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [taughtProgress, setTaughtProgress] = useState<TaughtProgress[]>([]);
  const [predefinedSubjects, setPredefinedSubjects] = useState<Subject[]>([]);
  
  // Class creation step-based form
  const [classStep, setClassStep] = useState<1 | 2>(1);
  const [selectedClassNumber, setSelectedClassNumber] = useState<string>('');
  const [selectedStream, setSelectedStream] = useState<string>('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [classNickname, setClassNickname] = useState<string>('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete confirmation states
  const [deleteClassDialog, setDeleteClassDialog] = useState<{ open: boolean; classId: string; className: string }>({ 
    open: false, 
    classId: '', 
    className: '' 
  });

  // Classes and subjects from user document
  const classes = user?.classes || [];
  const subjects = user?.subjects || [];

  useEffect(() => {
    let isMounted = true;
    let unsubStudents: (() => void) | undefined;
    let unsubProgress: (() => void) | undefined;
    
    const initialize = async () => {
      if (user?.id) {
        unsubStudents = subscribeToAllStudents((students) => {
          if (isMounted) setAllStudents(students.filter(s => s.independentTeacherId === user.id));
        });
        
        unsubProgress = subscribeToAllTaughtProgressForTeacher(user.id, (progress) => {
          if (isMounted) setTaughtProgress(progress);
        });
        
        // Load predefined subjects
        const subjects = await getSubjects(null);
        if (isMounted) setPredefinedSubjects(subjects);
        
        // Simulate loading
        setTimeout(() => {
          if (isMounted) setLoading(false);
        }, 500);
      }
    };

    initialize();

    return () => {
      isMounted = false;
      if (unsubStudents) unsubStudents();
      if (unsubProgress) unsubProgress();
    };
  }, [user?.id]);

  // Build class-subject combinations
  const assignments: ClassSubjectAssignment[] = [];
  subjects.forEach(subject => {
    subject.classIds.forEach(classId => {
      const className = classes.find(c => c.id === classId)?.name || classId;
      assignments.push({
        classId,
        className,
        subjectId: subject.id,
        subjectName: subject.name
      });
    });
  });

  // Get students count for a class
  const getStudentCount = (classId: string) => {
    return allStudents.filter(s => s.classId === classId).length;
  };

  // Get progress for a subject
  const getProgress = (subjectId: string): { percent: number; taught: number; total: number } => {
    const progress = taughtProgress.find(p => p.subjectId === subjectId);
    if (!progress) return { percent: 0, taught: 0, total: 0 };
    
    const taught = progress.items.filter(i => i.taught).length;
    const total = progress.items.length;
    const percent = total > 0 ? Math.round((taught / total) * 100) : 0;
    
    return { percent, taught, total };
  };

  // Get progress color
  const getProgressColor = (percent: number): string => {
    if (percent >= 80) return 'text-green-600';
    if (percent >= 50) return 'text-yellow-600';
    if (percent >= 25) return 'text-orange-600';
    return 'text-red-600';
  };

  const getProgressBgColor = (percent: number): string => {
    if (percent >= 80) return 'bg-green-500';
    if (percent >= 50) return 'bg-yellow-500';
    if (percent >= 25) return 'bg-orange-500';
    return 'bg-red-500';
  };

  // Calculate overall stats
  const totalClasses = getUniqueClassGroups().length;
  const totalSubjects = subjects.length;
  const totalStudents = allStudents.length;
  const avgProgress = (() => {
    if (assignments.length === 0) return 0;
    let totalPercent = 0;
    assignments.forEach(a => {
      const progress = taughtProgress.find(p => p.subjectId === a.subjectId);
      if (progress && progress.items.length > 0) {
        const taught = progress.items.filter(i => i.taught).length;
        totalPercent += Math.round((taught / progress.items.length) * 100);
      }
    });
    return Math.round(totalPercent / assignments.length);
  })();

  const copyReferralCode = () => {
    if (user?.referralCode) {
      navigator.clipboard.writeText(user.referralCode);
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
  };

  // Create classes with subjects
  const createClasses = async () => {
    if (!user || selectedSubjects.length === 0) {
      toast({ title: 'Error', description: 'Select at least one subject', variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      const classNum = parseInt(selectedClassNumber);
      const newClasses: { id: string; name: string; classNumber: number; stream: string | null; subjectName: string }[] = [];
      const newSubjects: { id: string; name: string; subjectName: string; classNumber: number; stream: string | null; classIds: string[] }[] = [];
      
      for (const subject of selectedSubjects) {
        const classId = `class_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const subjectId = `subject_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Build display name
        let displayName = classNickname || (selectedStream ? `${classNum} ${selectedStream}` : `${classNum}`);
        displayName = `${subject} (${displayName})`;
        
        newClasses.push({
          id: classId,
          name: displayName,
          classNumber: classNum,
          stream: selectedStream || null,
          subjectName: subject
        });
        
        newSubjects.push({
          id: subjectId,
          name: displayName,
          subjectName: subject,
          classNumber: classNum,
          stream: selectedStream || null,
          classIds: [classId]
        });
      }
      
      const updatedClasses = [...classes, ...newClasses];
      const updatedSubjects = [...subjects, ...newSubjects];
      
      await updateIndependentTeacher(user.id, { classes: updatedClasses, subjects: updatedSubjects });
      updateUser({ classes: updatedClasses, subjects: updatedSubjects });
      
      toast({ 
        title: 'Classes Created', 
        description: `Created ${selectedSubjects.length} class-subject combinations` 
      });
      
      resetClassForm();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirm delete class
  const confirmDeleteClass = (classId: string, className: string) => {
    const studentsInClass = allStudents.filter(s => s.classId === classId);
    if (studentsInClass.length > 0) {
      toast({ 
        title: 'Cannot Remove', 
        description: `${studentsInClass.length} student(s) are in this class`, 
        variant: 'destructive' 
      });
      return;
    }
    setDeleteClassDialog({ open: true, classId, className });
  };

  const removeClass = async () => {
    const { classId, className } = deleteClassDialog;
    if (!user) return;
    
    setIsSubmitting(true);
    const updatedClasses = classes.filter(c => c.id !== classId);
    const updatedSubjects = subjects.filter(s => !s.classIds.includes(classId));
    
    try {
      await updateIndependentTeacher(user.id, { classes: updatedClasses, subjects: updatedSubjects });
      updateUser({ classes: updatedClasses, subjects: updatedSubjects });
      toast({ title: 'Class Removed', description: `${className} has been removed` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
      setDeleteClassDialog({ open: false, classId: '', className: '' });
    }
  };

  // Get unique class groups for display
  const getUniqueClassGroups = () => {
    if (!classes) return [];
    
    const groups: Record<string, { 
      displayName: string; 
      classNumber: number;
      stream: string | null;
      subjects: { id: string; name: string; subjectName: string }[] 
    }> = {};
    
    classes.forEach((cls: any) => {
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
        subjectName: cls.subjectName || cls.name.split(' (')[0]
      });
    });
    
    return Object.values(groups);
  };

  // Stats data for horizontal pills
  const statsData = [
    { label: 'Classes', value: totalClasses, color: 'text-green-600', bgColor: 'bg-green-100' },
    { label: 'Subjects', value: totalSubjects, color: 'text-blue-600', bgColor: 'bg-blue-100' },
    { label: 'Students', value: totalStudents, color: 'text-purple-600', bgColor: 'bg-purple-100' },
    { label: 'Progress', value: `${avgProgress}%`, color: getProgressColor(avgProgress), bgColor: 'bg-green-100' },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="w-10 h-10 animate-spin text-green-600 mb-4" />
        <p className="text-muted-foreground">Loading your classes...</p>
      </div>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-green-50/30 space-y-4 md:space-y-6 px-3 md:px-0">
        {/* Welcome Header - Compact Mobile */}
        <div className="text-center pt-4 md:pt-6">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="inline-flex items-center justify-center w-12 h-12 md:w-16 md:h-16 rounded-full bg-gradient-to-br from-green-500 to-green-700 mb-3"
          >
            <GraduationCap className="w-6 h-6 md:w-8 md:h-8 text-white" />
          </motion.div>
          <h1 className="text-xl md:text-3xl font-bold mb-1">
            Welcome, {user?.name?.split(' ')[0]}!
          </h1>
          <p className="text-xs md:text-base text-muted-foreground">
            Select a class and subject to get started
          </p>
        </div>

        {/* Referral Code Card - Compact Mobile */}
        {user?.referralCode && (
          <div className="max-w-md mx-auto">
            <Card className="bg-gradient-to-r from-green-600 to-green-700 text-white border-0 shadow-lg shadow-green-200">
              <CardContent className="p-3 md:p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 md:gap-3">
                    <KeyRound className="w-4 h-4 md:w-5 md:h-5 opacity-80" />
                    <div>
                      <p className="text-[10px] md:text-xs opacity-80">Student Referral Code</p>
                      <span className="text-base md:text-xl font-bold tracking-wider">{user.referralCode}</span>
                    </div>
                  </div>
                  <Button 
                    size="sm" 
                    variant="ghost" 
                    className="text-white hover:bg-white/20 rounded-full h-8 w-8 p-0" 
                    onClick={copyReferralCode}
                  >
                    {copied ? <Check className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Stats Pills - Horizontal Scroll on Mobile */}
        <div className="flex md:grid md:grid-cols-4 gap-2 md:gap-4 max-w-lg mx-auto overflow-x-auto pb-2 -mx-3 px-3 md:mx-0 md:px-0 scrollbar-hide">
          {statsData.map((stat, index) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="flex-shrink-0 md:flex-shrink"
            >
              <Card className="bg-white border-0 shadow-md hover:shadow-lg transition-shadow rounded-xl overflow-hidden">
                <CardContent className="p-2.5 md:p-4">
                  <div className="text-center">
                    <p className="text-lg md:text-2xl font-bold {stat.color}">{stat.value}</p>
                    <p className="text-[10px] md:text-xs text-muted-foreground">{stat.label}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Existing Classes Grouped - Compact Mobile */}
        {getUniqueClassGroups().length > 0 && (
          <div className="max-w-4xl mx-auto space-y-3">
            <h4 className="font-medium text-sm text-muted-foreground">Your Classes:</h4>
            {getUniqueClassGroups().map((group) => (
              <div key={group.displayName} className="border rounded-xl p-3 md:p-4 bg-white shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-semibold text-sm md:text-base">{group.displayName}</h4>
                  <Badge variant="outline" className="text-xs">Class {group.classNumber}{group.stream ? ` ${group.stream}` : ''}</Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {group.subjects.map((subj) => (
                    <div key={subj.id} className="bg-gray-50 p-2.5 rounded-lg border flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{subj.subjectName}</p>
                      </div>
                      <X 
                        className="w-4 h-4 cursor-pointer hover:text-red-500 flex-shrink-0 ml-2" 
                        onClick={() => confirmDeleteClass(subj.id, subj.name)} 
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Step-based Class Creation - Compact Mobile */}
        <div className="max-w-4xl mx-auto">
          <Card className="border-green-200 bg-gradient-to-r from-green-50 to-emerald-50/50 shadow-md">
            <CardHeader className="pb-3">
              <CardTitle className="text-base md:text-lg flex items-center gap-2">
                <Plus className="w-4 h-4 md:w-5 md:h-5 text-green-600" />
                Create New Classes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Step Indicators */}
              <div className="flex items-center gap-1 md:gap-2 mb-4">
                {[1, 2].map((step) => (
                  <div key={step} className="flex items-center">
                    <div className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center text-xs md:text-sm font-medium ${
                      classStep >= step ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-600'
                    }`}>
                      {step}
                    </div>
                    {step < 2 && <div className={`w-8 md:w-12 h-0.5 md:h-1 ${classStep > step ? 'bg-green-600' : 'bg-gray-200'}`} />}
                  </div>
                ))}
              </div>
              
              <div className="text-xs md:text-sm text-muted-foreground mb-4">
                Step {classStep}: {classStep === 1 ? 'Select Class & Subjects' : 'Add Nickname & Create'}
              </div>
              
              {/* Step 1: Select Class and Subjects */}
              {classStep === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                    {/* Class Dropdown */}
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
                    
                    {/* Stream Dropdown (only for 11, 12) */}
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
                  
                  {/* Subject Multi-select */}
                  {getAvailableSubjects().length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-sm">Select Subjects * (tap to select)</Label>
                      <div className="flex flex-wrap gap-2">
                        {getAvailableSubjects().map((subject) => (
                          <Badge
                            key={subject}
                            variant={selectedSubjects.includes(subject) ? "default" : "outline"}
                            className={`cursor-pointer px-3 py-1.5 text-xs md:text-sm transition-all ${
                              selectedSubjects.includes(subject) 
                                ? 'bg-green-600 hover:bg-green-700' 
                                : 'hover:bg-green-100 bg-white'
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
                    onClick={() => setClassStep(2)} 
                    disabled={!selectedClassNumber || selectedSubjects.length === 0 || (parseInt(selectedClassNumber) >= 11 && !selectedStream)}
                    className="w-full md:w-auto bg-green-600 hover:bg-green-700"
                  >
                    Next: Add Nickname
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              )}
              
              {/* Step 2: Nickname and Create */}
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
                  
                  {/* Summary */}
                  <div className="bg-white p-3 md:p-4 rounded-lg border">
                    <h5 className="font-medium mb-2 text-sm">Summary:</h5>
                    <p className="text-sm">Class: <strong>{selectedStream ? `Class ${selectedClassNumber} ${selectedStream}` : `Class ${selectedClassNumber}`}</strong></p>
                    <p className="text-sm">Nickname: <strong>{classNickname || 'None'}</strong></p>
                    <p className="text-sm">Subjects: <strong>{selectedSubjects.join(', ')}</strong></p>
                    <p className="text-[10px] md:text-xs text-muted-foreground mt-2">
                      This will create {selectedSubjects.length} class-subject combinations.
                    </p>
                  </div>
                  
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setClassStep(1)} className="flex-1 md:flex-none">
                      <ChevronLeft className="w-4 h-4 mr-2" />
                      Back
                    </Button>
                    <Button 
                      onClick={createClasses} 
                      disabled={isSubmitting}
                      className="flex-1 md:flex-none bg-green-600 hover:bg-green-700"
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                      Create {selectedSubjects.length} Classes
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Class-Subject Cards for Selection */}
        {assignments.length > 0 && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gray-200" />
              <span className="text-xs md:text-sm text-muted-foreground">Select a class</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
              {assignments.map((assignment, index) => {
                const studentCount = getStudentCount(assignment.classId);
                const progress = getProgress(assignment.subjectId);

                return (
                  <motion.div
                    key={`${assignment.classId}_${assignment.subjectId}`}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <Card 
                      className="cursor-pointer hover:border-green-500 hover:shadow-lg transition-all group overflow-hidden"
                      onClick={() => onSelect(assignment)}
                    >
                      {/* Color bar at top based on progress */}
                      <div className={`h-1 ${
                        progress.percent >= 80 
                          ? 'bg-gradient-to-r from-green-400 to-green-600'
                          : progress.percent >= 50
                            ? 'bg-gradient-to-r from-yellow-400 to-yellow-600'
                            : progress.percent >= 25
                              ? 'bg-gradient-to-r from-orange-400 to-orange-600'
                              : 'bg-gradient-to-r from-green-400 to-green-600'
                      }`} />
                      
                      <CardContent className="p-3 md:p-4">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center gap-2 md:gap-3">
                            <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-green-100 flex items-center justify-center group-hover:bg-green-200 transition-colors">
                              <BookOpen className="w-4 h-4 md:w-5 md:h-5 text-green-600" />
                            </div>
                            <div>
                              <h3 className="font-semibold text-sm md:text-base">{assignment.className}</h3>
                              <p className="text-xs md:text-sm text-muted-foreground">{assignment.subjectName}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 md:w-5 md:h-5 text-gray-400 group-hover:text-green-600 transition-colors" />
                        </div>

                        {/* Progress Bar */}
                        {progress.total > 0 && (
                          <div className="mb-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] md:text-xs text-muted-foreground">
                                {progress.taught}/{progress.total} topics
                              </span>
                              <span className={`text-xs font-bold ${getProgressColor(progress.percent)}`}>
                                {progress.percent}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                              <div 
                                className={`h-full ${getProgressBgColor(progress.percent)} transition-all duration-300`}
                                style={{ width: `${progress.percent}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Status badges */}
                        <div className="flex items-center justify-between mt-2 pt-2 border-t">
                          <Badge variant="secondary" className="text-[10px]">
                            <Users className="w-2.5 h-2.5 mr-0.5" />
                            {studentCount} students
                          </Badge>
                          <span className="text-[10px] text-green-600 font-medium group-hover:underline">
                            Open →
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
        
        {/* Teaching Planner */}
        <div className="max-w-4xl mx-auto">
          <TeachingPlanner
            assignments={assignments}
            getClassName={(classId) => classes.find(c => c.id === classId)?.name || classId}
            getSubjectName={(subjectId) => subjects.find(s => s.id === subjectId)?.name || subjectId}
          />
        </div>

        {/* Global Styles for hiding scrollbar */}
        <style jsx global>{`
          .scrollbar-hide::-webkit-scrollbar {
            display: none;
          }
          .scrollbar-hide {
            -ms-overflow-style: none;
            scrollbar-width: none;
          }
        `}</style>
      </div>

      {/* Delete Class Confirmation Dialog */}
      <AlertDialog open={deleteClassDialog.open} onOpenChange={(open) => setDeleteClassDialog({ ...deleteClassDialog, open })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-orange-500" />
              Delete Class
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteClassDialog.className}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={removeClass}
              disabled={isSubmitting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
