'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuthStore, useAppStore, TeacherAssignment, SyllabusAssignment, User } from '@/lib/store';
import { useToast } from '@/hooks/use-toast';
import { 
  subscribeToInstitute,
  TaughtProgress,
  subscribeToAllTaughtProgressForTeacher,
  getUser,
  getStudentsForInstitute,
  createAnnouncement,
  deleteAnnouncement,
  subscribeToAnnouncementsForTeacher,
  subscribeToAnnouncementCompletions,
  updateAnnouncementTotalStudents,
  Announcement,
  AnnouncementCompletion
} from '@/lib/firebase-service';
import { TeachingPlanner } from '@/components/app/TeachingPlanner';
import { 
  BookOpen, 
  ChevronRight, 
  Users,
  GraduationCap,
  Loader2,
  CheckCircle2,
  Building2,
  TrendingUp,
  AlertCircle,
  Copy,
  Check,
  ClipboardList,
  Calendar,
  Clock,
  Plus,
  Trash2,
  Filter
} from 'lucide-react';

interface TeacherClassSelectorProps {
  onSelect: (assignment: TeacherAssignment) => void;
}

export function TeacherClassSelector({ onSelect }: TeacherClassSelectorProps) {
  const { user } = useAuthStore();
  const { 
    institute, 
    setInstitute
  } = useAppStore();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [syllabusAssignments, setSyllabusAssignments] = useState<SyllabusAssignment[]>([]);
  const [taughtProgress, setTaughtProgress] = useState<TaughtProgress[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [copied, setCopied] = useState(false);

  // Announcements state
  const [showAnnouncementSection, setShowAnnouncementSection] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementCompletions, setAnnouncementCompletions] = useState<Record<string, AnnouncementCompletion[]>>({});
  const [newAnnouncement, setNewAnnouncement] = useState<{
    type: 'homework' | 'message' | 'exam_notice';
    title: string;
    description: string;
    dueDate: string;
    expiryDate: string;
  }>({ type: 'homework', title: '', description: '', dueDate: '', expiryDate: '' });
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [creatingAnnouncement, setCreatingAnnouncement] = useState(false);
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [expandedAnnouncement, setExpandedAnnouncement] = useState<string | null>(null);

  // Get teacher's assignments
  const assignments = user?.assignments || [];

  // Copy referral code to clipboard
  const copyReferralCode = () => {
    if (institute?.referralCode) {
      navigator.clipboard.writeText(institute.referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  useEffect(() => {
    let isMounted = true;
    let unsubInstitute: (() => void) | undefined;
    let unsubProgress: (() => void) | undefined;
    
    const initialize = async () => {
      if (user?.instituteId && user?.id) {
        // Subscribe to institute
        unsubInstitute = subscribeToInstitute(user.instituteId, (inst) => {
          if (isMounted) setInstitute(inst);
        });

        // Load syllabus assignments directly from Firebase
        try {
          const userData = await getUser(user.id);
          console.log('[TeacherClassSelector] Loaded userData from Firebase:', userData?.syllabusAssignments);
          if (userData?.syllabusAssignments && isMounted) {
            setSyllabusAssignments(userData.syllabusAssignments);
          }
        } catch (error) {
          console.error('Error loading syllabus assignments:', error);
        }
        
        // Subscribe to taught progress
        unsubProgress = subscribeToAllTaughtProgressForTeacher(user.id, (progress) => {
          console.log('[TeacherClassSelector] Received taughtProgress:', progress);
          console.log('[TeacherClassSelector] Progress subjectIds:', progress.map(p => ({ subjectId: p.subjectId, itemsCount: p.items?.length })));
          if (isMounted) setTaughtProgress(progress);
        });
        
        // Fetch students once (one-time fetch, not subscription for better performance)
        try {
          const instituteStudents = await getStudentsForInstitute(user.instituteId);
          console.log('[TeacherClassSelector] Fetched students:', instituteStudents.length);
          if (isMounted) setStudents(instituteStudents);
        } catch (error) {
          console.error('Error fetching students:', error);
        }
      }
      
      // Use a microtask to defer setState
      queueMicrotask(() => {
        if (isMounted) setLoading(false);
      });
    };

    initialize();

    return () => {
      isMounted = false;
      if (unsubInstitute) unsubInstitute();
      if (unsubProgress) unsubProgress();
    };
  }, [user, setInstitute]);

  // Subscribe to announcements
  useEffect(() => {
    if (!user?.id) return;

    const unsubscribe = subscribeToAnnouncementsForTeacher(user.id, (announcementsData) => {
      // Filter out expired announcements
      const now = new Date();
      const active = announcementsData.filter(a => {
        const notExpired = !a.expiryDate || new Date(a.expiryDate) > now;
        return notExpired;
      });
      setAnnouncements(active);

      // Subscribe to completions for each announcement
      active.forEach(announcement => {
        subscribeToAnnouncementCompletions(announcement.id, (completions) => {
          setAnnouncementCompletions(prev => ({
            ...prev,
            [announcement.id]: completions
          }));
        });
      });
    });

    return () => {
      unsubscribe();
    };
  }, [user?.id]);

  // Handle creating announcement for multiple classes
  const handleCreateAnnouncement = async () => {
    if (!user?.id || selectedClasses.length === 0 || !newAnnouncement.title.trim() || !newAnnouncement.description.trim()) {
      toast({ title: 'Error', description: 'Please fill in all fields and select at least one class', variant: 'destructive' });
      return;
    }

    setCreatingAnnouncement(true);
    try {
      // Create announcement for each selected class
      for (const classId of selectedClasses) {
        const assignment = assignments.find(a => a.classId === classId);
        const announcement = await createAnnouncement(user.id, {
          classId: classId,
          subjectId: assignment?.subjectId,
          type: newAnnouncement.type,
          title: newAnnouncement.title,
          description: newAnnouncement.description,
          dueDate: newAnnouncement.dueDate ? new Date(newAnnouncement.dueDate) : undefined,
          expiryDate: newAnnouncement.expiryDate ? new Date(newAnnouncement.expiryDate) : undefined,
          instituteId: user.instituteId,
        });

        // Update total students count for this class
        const studentCount = getStudentCount(classId, assignment?.subjectId);
        if (studentCount > 0) {
          await updateAnnouncementTotalStudents(announcement.id, studentCount);
        }
      }

      toast({ title: 'Created', description: `${newAnnouncement.type === 'homework' ? 'Homework' : 'Announcement'} sent to ${selectedClasses.length} class(es)` });
      setNewAnnouncement({ type: 'homework', title: '', description: '', dueDate: '', expiryDate: '' });
      setSelectedClasses([]);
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
      setExpandedAnnouncement(null);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  // Toggle class selection
  const toggleClassSelection = (classId: string) => {
    setSelectedClasses(prev => 
      prev.includes(classId) 
        ? prev.filter(id => id !== classId)
        : [...prev, classId]
    );
  };

  // Get class name
  const getClassName = (classId: string) => {
    return institute?.classes.find(c => c.id === classId)?.name || classId;
  };

  // Get subject name
  const getSubjectName = (subjectId: string) => {
    return institute?.subjects.find(s => s.id === subjectId)?.name || subjectId;
  };

  // Get students count for a class-subject (checking both classId and enrollments)
  const getStudentCount = (classId: string, subjectId?: string) => {
    return students.filter(s => {
      // Check direct classId match
      if (s.classId === classId) return true;
      
      // Check enrollments array
      if (s.enrollments && s.enrollments.length > 0) {
        return s.enrollments.some(e => 
          e.classId === classId || (subjectId && e.subjectId === subjectId)
        );
      }
      
      return false;
    }).length;
  };

  // Check if syllabus is assigned
  const hasSyllabusAssigned = (classId: string, subjectId: string) => {
    const assignment = syllabusAssignments.find(
      a => a.classId === classId && a.subjectId === subjectId
    );
    return !!assignment?.syllabusId;
  };

  // Get syllabus name
  const getSyllabusName = (classId: string, subjectId: string) => {
    const assignment = syllabusAssignments.find(
      a => a.classId === classId && a.subjectId === subjectId
    );
    return assignment?.syllabusName;
  };

  // Get progress for a class-subject
  // IMPORTANT: TaughtProgress is stored with subjectId = institute's subject UUID (the subjectId parameter)
  // NOT with the syllabusId (like 'class11_chemistry')
  const getProgress = (classId: string, subjectId: string): { percent: number; taught: number; total: number } => {
    console.log('[TeacherClassSelector] getProgress called with:', { classId, subjectId });
    console.log('[TeacherClassSelector] taughtProgress:', taughtProgress.map(p => ({ subjectId: p.subjectId, itemsCount: p.items?.length })));
    
    // IMPORTANT: TaughtProgress is stored with the institute's subjectId (UUID), not the syllabusId
    // So we search using the subjectId parameter directly
    let progress = taughtProgress.find(p => p.subjectId === subjectId);
    
    console.log('[TeacherClassSelector] Looking for progress with subjectId:', subjectId, 'found:', !!progress);
    
    // Fallback: Also try syllabusId formats for backwards compatibility
    if (!progress) {
      const syllabusAssignment = syllabusAssignments.find(
        a => a.classId === classId && a.subjectId === subjectId
      );
      
      if (syllabusAssignment?.syllabusId) {
        // Try with syllabusId directly
        progress = taughtProgress.find(p => p.subjectId === syllabusAssignment.syllabusId);
        
        // Try with underscores converted to spaces
        if (!progress && syllabusAssignment.syllabusId.includes('_')) {
          const alternateId = syllabusAssignment.syllabusId.replace(/_/g, ' ');
          progress = taughtProgress.find(p => p.subjectId === alternateId);
        }
        
        // Try with spaces converted to underscores
        if (!progress && syllabusAssignment.syllabusId.includes(' ')) {
          const alternateId = syllabusAssignment.syllabusId.replace(/ /g, '_');
          progress = taughtProgress.find(p => p.subjectId === alternateId);
        }
        
        console.log('[TeacherClassSelector] Fallback search with syllabusId:', syllabusAssignment.syllabusId, 'found:', !!progress);
      }
    }
    
    if (!progress) return { percent: 0, taught: 0, total: 0 };
    
    const taught = progress.items.filter(i => i.taught).length;
    const total = progress.items.length;
    const percent = total > 0 ? Math.round((taught / total) * 100) : 0;
    
    console.log('[TeacherClassSelector] Progress calculated:', { taught, total, percent });
    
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
  const totalClasses = assignments.length;
  const totalStudents = students.length;
  const avgProgress = (() => {
    if (assignments.length === 0) return 0;
    let totalPercent = 0;
    let countWithProgress = 0;
    assignments.forEach(a => {
      const prog = getProgress(a.classId, a.subjectId);
      if (prog.total > 0) {
        totalPercent += prog.percent;
        countWithProgress++;
      }
    });
    return countWithProgress > 0 ? Math.round(totalPercent / countWithProgress) : 0;
  })();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="w-10 h-10 animate-spin text-purple-600 mb-4" />
        <p className="text-muted-foreground">Loading your classes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="text-center">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 mb-4"
        >
          <GraduationCap className="w-8 h-8 text-white" />
        </motion.div>
        <h1 className="text-3xl font-bold mb-2">
          Welcome, {user?.name?.split(' ')[0]}!
        </h1>
        <p className="text-muted-foreground">
          Select a class and subject to get started
        </p>
      </div>

      {/* Institute Info Card */}
      {institute && (
        <div className="max-w-md mx-auto flex flex-col sm:flex-row gap-4">
          <Card className="flex-1 bg-gradient-to-r from-purple-500 to-purple-700 text-white">
            <CardContent className="p-4 text-center">
              <div className="flex items-center justify-center gap-2 mb-1">
                <Building2 className="w-5 h-5" />
                <span className="font-semibold">{institute.name}</span>
              </div>
              <p className="text-xs opacity-80">Your registered institute</p>
            </CardContent>
          </Card>
          
          {/* Referral Code Card */}
          {institute.referralCode && (
            <Card className="flex-1 bg-gradient-to-r from-blue-500 to-blue-700 text-white">
              <CardContent className="p-4 text-center">
                <p className="text-sm opacity-80">Student Referral Code</p>
                <div className="flex items-center justify-center gap-2 mt-1">
                  <span className="text-xl font-bold tracking-wider">{institute.referralCode}</span>
                  <Button size="sm" variant="ghost" className="text-white hover:bg-white/20 p-1 h-auto" onClick={copyReferralCode}>
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-xs opacity-80 mt-1">Share with students</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-3 gap-4 max-w-md mx-auto">
        <div className="text-center">
          <p className="text-2xl font-bold text-purple-600">{totalClasses}</p>
          <p className="text-xs text-muted-foreground">Classes</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-blue-600">
            {new Set(assignments.map(a => a.subjectId)).size}
          </p>
          <p className="text-xs text-muted-foreground">Subjects</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-green-600">{totalStudents}</p>
          <p className="text-xs text-muted-foreground">Students</p>
        </div>
      </div>

      {/* Homework & Announcements Section */}
      <div className="border rounded-xl overflow-hidden">
        <button
          className="w-full flex items-center justify-between p-4 bg-gradient-to-r from-purple-50 to-blue-50 hover:from-purple-100 hover:to-blue-100 transition-colors"
          onClick={() => setShowAnnouncementSection(!showAnnouncementSection)}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
              <ClipboardList className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-left">
              <h3 className="font-semibold">Homework & Announcements</h3>
              <p className="text-xs text-muted-foreground">
                {announcements.length} active • Send to multiple classes
              </p>
            </div>
          </div>
          <ChevronRight className={`w-5 h-5 text-purple-600 transition-transform ${showAnnouncementSection ? 'rotate-90' : ''}`} />
        </button>

        {showAnnouncementSection && (
          <div className="p-4 space-y-4 border-t">
            {/* Create New Announcement */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Create New
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Type and Title */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Type</Label>
                    <select
                      className="w-full border rounded-md p-2 text-sm"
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
                    />
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label>Description</Label>
                  <textarea
                    className="w-full border rounded-md p-2 min-h-[80px] text-sm"
                    placeholder="Enter description..."
                    value={newAnnouncement.description}
                    onChange={(e) => setNewAnnouncement({ ...newAnnouncement, description: e.target.value })}
                  />
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Due Date (Optional)</Label>
                    <Input
                      type="date"
                      value={newAnnouncement.dueDate}
                      onChange={(e) => setNewAnnouncement({ ...newAnnouncement, dueDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Expiry Date (Optional)</Label>
                    <Input
                      type="date"
                      value={newAnnouncement.expiryDate}
                      onChange={(e) => setNewAnnouncement({ ...newAnnouncement, expiryDate: e.target.value })}
                    />
                  </div>
                </div>

                {/* Class Selection */}
                <div className="space-y-2">
                  <Label>Select Classes (Multiple)</Label>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {assignments.map((assignment) => {
                      const className = getClassName(assignment.classId);
                      const subjectName = getSubjectName(assignment.subjectId);
                      const isSelected = selectedClasses.includes(assignment.classId);
                      
                      return (
                        <label
                          key={`${assignment.classId}_${assignment.subjectId}`}
                          className={`flex items-center gap-2 p-2 border rounded-lg cursor-pointer transition-colors ${
                            isSelected ? 'bg-purple-100 border-purple-400' : 'hover:bg-gray-50'
                          }`}
                        >
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleClassSelection(assignment.classId)}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{className}</p>
                            <p className="text-xs text-muted-foreground truncate">{subjectName}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Create Button */}
                <Button
                  onClick={handleCreateAnnouncement}
                  disabled={creatingAnnouncement || selectedClasses.length === 0 || !newAnnouncement.title.trim() || !newAnnouncement.description.trim()}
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
                      Send to {selectedClasses.length > 0 ? selectedClasses.length : 'Selected'} Class(es)
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Filter and List */}
            <div className="space-y-3">
              {/* Filter */}
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-muted-foreground" />
                <select
                  className="border rounded-md px-2 py-1 text-sm"
                  value={filterClassId}
                  onChange={(e) => setFilterClassId(e.target.value)}
                >
                  <option value="all">All Classes</option>
                  {assignments.map((a) => (
                    <option key={a.classId} value={a.classId}>
                      {getClassName(a.classId)}
                    </option>
                  ))}
                </select>
                <span className="text-sm text-muted-foreground ml-auto">
                  {filterClassId === 'all' ? announcements.length : announcements.filter(a => a.classId === filterClassId).length} items
                </span>
              </div>

              {/* Announcements List */}
              {announcements.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-6 text-center">
                    <ClipboardList className="w-10 h-10 mx-auto text-gray-400 mb-2" />
                    <p className="text-sm text-muted-foreground">No announcements yet</p>
                    <p className="text-xs text-muted-foreground">Create your first announcement above</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-2">
                  {(filterClassId === 'all' ? announcements : announcements.filter(a => a.classId === filterClassId)).map((announcement) => {
                    const completions = announcementCompletions[announcement.id] || [];
                    const completionPercentage = announcement.totalStudents > 0
                      ? Math.round((announcement.completionCount / announcement.totalStudents) * 100)
                      : 0;
                    const className = getClassName(announcement.classId);
                    const subjectName = announcement.subjectId ? getSubjectName(announcement.subjectId) : '';

                    return (
                      <Card key={announcement.id} className="overflow-hidden">
                        <CardContent className="p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 flex-1 min-w-0">
                              {announcement.type === 'homework' && <span className="text-lg">📝</span>}
                              {announcement.type === 'message' && <span className="text-lg">📢</span>}
                              {announcement.type === 'exam_notice' && <span className="text-lg">📋</span>}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-medium text-sm truncate">{announcement.title}</h4>
                                  <Badge variant="secondary" className="text-xs">
                                    {className}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                                  {announcement.description}
                                </p>
                                <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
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
                              className="text-red-500 hover:bg-red-50 shrink-0"
                              onClick={() => handleDeleteAnnouncement(announcement.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>

                          {/* Completion Progress */}
                          <div className="mt-3 pt-2 border-t">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span>Completion</span>
                              <span>{announcement.completionCount}/{announcement.totalStudents || 0} students ({completionPercentage}%)</span>
                            </div>
                            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-green-500 rounded-full transition-all"
                                style={{ width: `${completionPercentage}%` }}
                              />
                            </div>

                            {/* Toggle to show completions */}
                            {announcement.completionCount > 0 && (
                              <button
                                className="text-xs text-purple-600 hover:underline mt-2"
                                onClick={() => setExpandedAnnouncement(expandedAnnouncement === announcement.id ? null : announcement.id)}
                              >
                                {expandedAnnouncement === announcement.id ? 'Hide' : 'Show'} completed students
                              </button>
                            )}

                            {expandedAnnouncement === announcement.id && completions.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {completions.map((c) => (
                                  <span
                                    key={c.id}
                                    className="inline-flex items-center gap-1 bg-green-100 text-green-800 px-2 py-0.5 rounded-full text-xs"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    {c.studentName}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Class-Subject Cards */}
      {assignments.length === 0 ? (
        <div className="space-y-4">
          <Card className="border-dashed border-2 border-orange-300 bg-orange-50/50">
            <CardContent className="py-8 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-orange-100 flex items-center justify-center mb-4">
                <BookOpen className="w-8 h-8 text-orange-500" />
              </div>
              <h3 className="text-lg font-semibold text-orange-800 mb-2">No Classes Assigned Yet</h3>
              <p className="text-muted-foreground mb-2">
                You haven't been assigned to any classes yet.
              </p>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Contact your institute administrator to get assigned to classes and subjects.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-sm text-muted-foreground">Select a class to view dashboard</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assignments.map((assignment, index) => {
              const className = getClassName(assignment.classId);
              const subjectName = getSubjectName(assignment.subjectId);
              const studentCount = getStudentCount(assignment.classId, assignment.subjectId);
              const hasSyllabus = hasSyllabusAssigned(assignment.classId, assignment.subjectId);
              const syllabusName = getSyllabusName(assignment.classId, assignment.subjectId);
              const progress = getProgress(assignment.classId, assignment.subjectId);

              return (
                <motion.div
                  key={`${assignment.classId}_${assignment.subjectId}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <Card 
                    className="cursor-pointer hover:border-purple-500 hover:shadow-lg transition-all group overflow-hidden"
                    onClick={() => onSelect(assignment)}
                  >
                    {/* Color bar at top */}
                    <div className={`h-1.5 ${
                      progress.percent >= 80 
                        ? 'bg-gradient-to-r from-green-400 to-green-600'
                        : progress.percent >= 50
                          ? 'bg-gradient-to-r from-yellow-400 to-yellow-600'
                          : progress.percent >= 25
                            ? 'bg-gradient-to-r from-orange-400 to-orange-600'
                            : hasSyllabus 
                              ? 'bg-gradient-to-r from-purple-400 to-purple-600' 
                              : 'bg-gradient-to-r from-orange-400 to-orange-600'
                    }`} />
                    
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                            <BookOpen className="w-5 h-5 text-purple-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold">{className}</h3>
                            <p className="text-sm text-muted-foreground">{subjectName}</p>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-purple-600 transition-colors" />
                      </div>

                      {/* Progress Bar - Show if syllabus is assigned */}
                      {hasSyllabus && (
                        <div className="mb-3">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-muted-foreground">
                              {progress.total > 0 ? `${progress.taught} of ${progress.total} topics taught` : 'Click to start tracking'}
                            </span>
                            <span className={`text-sm font-bold ${getProgressColor(progress.percent)}`}>
                              {progress.percent}%
                            </span>
                          </div>
                          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${getProgressBgColor(progress.percent)} transition-all duration-300`}
                              style={{ width: `${progress.percent}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Status badges */}
                      <div className="flex flex-wrap gap-2 mb-2">
                        <Badge variant="secondary" className="text-xs">
                          <Users className="w-3 h-3 mr-1" />
                          {studentCount} students
                        </Badge>
                        {hasSyllabus ? (
                          <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Syllabus Set
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs bg-orange-50 text-orange-700 border-orange-200">
                            <AlertCircle className="w-3 h-3 mr-1" />
                            No Syllabus
                          </Badge>
                        )}
                      </div>

                      {/* Syllabus name if available */}
                      {syllabusName && (
                        <p className="text-xs text-muted-foreground truncate">
                          📚 {syllabusName}
                        </p>
                      )}

                      {/* Click to enter hint */}
                      <div className="mt-3 pt-3 border-t">
                        <span className="text-xs text-purple-600 font-medium group-hover:underline">
                          Open →
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </>
      )}

      {/* Teaching Planner */}
      <div className="mt-8">
        <TeachingPlanner
          instituteId={user?.instituteId}
          assignments={assignments}
          getClassName={getClassName}
          getSubjectName={getSubjectName}
        />
      </div>

      {/* Help text */}
      {assignments.length > 1 && (
        <p className="text-center text-sm text-muted-foreground">
          You can switch between classes anytime from the dashboard
        </p>
      )}
    </div>
  );
}
