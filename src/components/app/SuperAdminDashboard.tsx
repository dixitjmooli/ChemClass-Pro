'use client';

import { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  Users,
  School,
  UserCheck,
  Building2,
  Crown,
  Plus,
  Loader2,
  TrendingUp,
  TrendingDown,
  Activity,
  UserPlus,
  Search,
  ChevronDown,
  ChevronUp,
  Database,
  Globe,
  Zap,
  Award,
  AlertCircle,
  CheckCircle,
  XCircle,
  GraduationCap,
  Key,
  Lock,
  Copy,
  Trash2,
  UserCog,
  BookOpen,
} from 'lucide-react';
import { useAppStore, useAuthStore } from '@/lib/store';
import { subscribeToAllUsers, subscribeToAllInstitutes, subscribeToAllProgressUnfiltered, updateUserPassword, deleteInstitute, deleteUser, deleteAllData } from '@/lib/firebase-service';
import { useToast } from '@/hooks/use-toast';
import { Institute } from '@/lib/firebase-service';

type TabType = 'institutes' | 'independent-teachers';

export function SuperAdminDashboard() {
  const { user } = useAuthStore();
  const { allStudents, setAllStudents, allProgress, setAllProgress } = useAppStore();
  
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('institutes');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedInstitute, setExpandedInstitute] = useState<string | null>(null);
  const [expandedTeacher, setExpandedTeacher] = useState<string | null>(null);
  const [institutes, setInstitutes] = useState<Institute[]>([]);
  const { toast } = useToast();

  // Password reset state
  const [resetPasswordDialog, setResetPasswordDialog] = useState<{
    open: boolean;
    userId: string;
    userName: string;
    userEmail: string;
  } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // Delete institute state
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    instituteId: string;
    instituteName: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Delete user state
  const [deleteUserDialog, setDeleteUserDialog] = useState<{
    open: boolean;
    userId: string;
    userName: string;
    userEmail: string;
    userType: 'teacher' | 'student' | 'independent_teacher';
  } | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  // Delete all data state
  const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  // Load all data
  useEffect(() => {
    const unsubUsers = subscribeToAllUsers((users) => {
      setAllStudents(users);
      setIsLoading(false);
    });
    
    const unsubProgress = subscribeToAllProgressUnfiltered((progress) => {
      setAllProgress(progress);
    });

    const unsubInstitutes = subscribeToAllInstitutes((inst) => {
      setInstitutes(inst);
    });
    
    return () => {
      unsubUsers();
      unsubProgress();
      unsubInstitutes();
    };
  }, [setAllStudents, setAllProgress]);

  // Get users by role
  const instituteOwners = useMemo(() => allStudents.filter(u => u.role === 'institute_owner'), [allStudents]);
  const teachers = useMemo(() => allStudents.filter(u => u.role === 'teacher'), [allStudents]);
  const students = useMemo(() => allStudents.filter(u => u.role === 'student'), [allStudents]);
  const independentTeachers = useMemo(() => allStudents.filter(u => u.role === 'independent_teacher'), [allStudents]);

  // Calculate institute statistics
  const instituteStats = useMemo(() => {
    return institutes.map(institute => {
      const instituteStudents = students.filter(s => s.instituteId === institute.id);
      const instituteTeachers = teachers.filter(t => t.instituteId === institute.id);
      const owner = instituteOwners.find(o => o.id === institute.ownerId);

      return {
        ...institute,
        studentCount: instituteStudents.length,
        teacherCount: instituteTeachers.length,
        owner: owner,
        students: instituteStudents,
        teachers: instituteTeachers,
        isActive: true,
      };
    }).sort((a, b) => b.studentCount - a.studentCount);
  }, [institutes, students, teachers, instituteOwners]);

  // Calculate independent teacher statistics
  const independentTeacherStats = useMemo(() => {
    return independentTeachers.map(teacher => {
      // Students enrolled with this independent teacher
      const teacherStudents = students.filter(s => 
        s.independentTeacherId === teacher.id || 
        s.enrollments?.some(e => e.teacherId === teacher.id)
      );
      
      // Get unique subjects count
      const subjectCount = teacher.subjects?.length || 0;
      const classCount = teacher.classes?.length || 0;

      return {
        ...teacher,
        studentCount: teacherStudents.length,
        subjectCount,
        classCount,
        students: teacherStudents,
        subjects: teacher.subjects || [],
        classes: teacher.classes || [],
      };
    }).sort((a, b) => b.studentCount - a.studentCount);
  }, [independentTeachers, students]);

  // Growth metrics
  const growthMetrics = useMemo(() => {
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const newInstitutesThisMonth = institutes.filter(i => new Date(i.createdAt) >= thisMonth).length;
    const newStudentsThisMonth = students.filter(s => new Date(s.createdAt) >= thisMonth).length;
    const newTeachersThisMonth = teachers.filter(t => new Date(t.createdAt) >= thisMonth).length;
    const newIndependentTeachersThisMonth = independentTeachers.filter(t => new Date(t.createdAt) >= thisMonth).length;

    return {
      newInstitutesThisMonth,
      newStudentsThisMonth,
      newTeachersThisMonth,
      newIndependentTeachersThisMonth,
    };
  }, [institutes, students, teachers, independentTeachers]);

  // Filter institutes by search
  const filteredInstitutes = useMemo(() => {
    if (!searchQuery) return instituteStats;
    return instituteStats.filter(i => 
      i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      i.referralCode.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [instituteStats, searchQuery]);

  // Filter independent teachers by search
  const filteredIndependentTeachers = useMemo(() => {
    if (!searchQuery) return independentTeacherStats;
    return independentTeacherStats.filter(t => 
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.referralCode?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [independentTeacherStats, searchQuery]);

  // Format date
  const formatDate = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return new Date(date).toLocaleDateString();
  };

  // Handle password reset
  const handleResetPassword = async () => {
    if (!resetPasswordDialog || !newPassword || newPassword.length < 6) {
      toast({
        title: 'Invalid Password',
        description: 'Password must be at least 6 characters',
        variant: 'destructive',
      });
      return;
    }

    setIsResetting(true);
    try {
      await updateUserPassword(resetPasswordDialog.userId, newPassword);
      toast({
        title: 'Password Updated',
        description: `Password reset for ${resetPasswordDialog.userName}`,
      });
      setResetPasswordDialog(null);
      setNewPassword('');
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to reset password',
        variant: 'destructive',
      });
    } finally {
      setIsResetting(false);
    }
  };

  // Generate random password
  const generatePassword = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let password = '';
    for (let i = 0; i < 8; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(password);
  };

  // Copy to clipboard
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied!', description: 'Password copied to clipboard' });
  };

  // Handle delete institute
  const handleDeleteInstitute = async () => {
    if (!deleteDialog) return;

    setIsDeleting(true);
    try {
      await deleteInstitute(deleteDialog.instituteId);
      toast({
        title: 'Institute Deleted',
        description: `${deleteDialog.instituteName} and all its data have been deleted. Usernames are now available for reuse.`,
      });
      setDeleteDialog(null);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete institute',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle delete individual user (teacher/student/independent_teacher)
  const handleDeleteUser = async () => {
    if (!deleteUserDialog) return;

    setIsDeletingUser(true);
    try {
      await deleteUser(deleteUserDialog.userId);
      toast({
        title: 'User Deleted',
        description: `${deleteUserDialog.userName} has been deleted. Username is now available for reuse.`,
      });
      setDeleteUserDialog(null);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete user',
        variant: 'destructive',
      });
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Handle delete ALL data
  const handleDeleteAllData = async () => {
    setIsDeletingAll(true);
    try {
      const stats = await deleteAllData();
      toast({
        title: 'All Data Deleted!',
        description: `Deleted: ${stats.usersDeleted} users, ${stats.institutesDeleted} institutes, ${stats.progressDeleted} progress records, ${stats.testsDeleted} tests`,
      });
      setShowDeleteAllDialog(false);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete all data',
        variant: 'destructive',
      });
    } finally {
      setIsDeletingAll(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Crown className="w-6 h-6 text-yellow-500" />
            Super Admin Panel
          </h1>
          <p className="text-muted-foreground">Manage all institutes, independent teachers and students</p>
        </div>
        <Button
          variant="outline"
          className="border-red-500 text-red-600 hover:bg-red-50"
          onClick={() => setShowDeleteAllDialog(true)}
        >
          <Trash2 className="w-4 h-4 mr-2" />
          Reset Database
        </Button>
      </div>

      {/* Top Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-purple-100 text-sm">Total Institutes</p>
                  <p className="text-3xl font-bold">{institutes.length}</p>
                </div>
                <School className="w-10 h-10 text-purple-200" />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="bg-gradient-to-br from-indigo-500 to-indigo-600 text-white">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-indigo-100 text-sm">Independent Teachers</p>
                  <p className="text-3xl font-bold">{independentTeachers.length}</p>
                </div>
                <UserCog className="w-10 h-10 text-indigo-200" />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-sm">Institute Teachers</p>
                  <p className="text-3xl font-bold">{teachers.length}</p>
                </div>
                <UserCheck className="w-10 h-10 text-blue-200" />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-100 text-sm">Total Students</p>
                  <p className="text-3xl font-bold">{students.length}</p>
                </div>
                <Users className="w-10 h-10 text-green-200" />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <Card className="bg-gradient-to-br from-pink-500 to-rose-500 text-white">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-pink-100 text-sm">Progress Records</p>
                  <p className="text-3xl font-bold">{allProgress.length}</p>
                </div>
                <Activity className="w-10 h-10 text-pink-200" />
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Growth Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-green-100 rounded-lg">
                  <TrendingUp className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">New Institutes (This Month)</p>
                  <p className="text-2xl font-bold">+{growthMetrics.newInstitutesThisMonth}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-indigo-100 rounded-lg">
                  <UserCog className="w-6 h-6 text-indigo-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">New Ind. Teachers (This Month)</p>
                  <p className="text-2xl font-bold">+{growthMetrics.newIndependentTeachersThisMonth}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-blue-100 rounded-lg">
                  <UserPlus className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">New Students (This Month)</p>
                  <p className="text-2xl font-bold">+{growthMetrics.newStudentsThisMonth}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-purple-100 rounded-lg">
                  <GraduationCap className="w-6 h-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">New Inst. Teachers (This Month)</p>
                  <p className="text-2xl font-bold">+{growthMetrics.newTeachersThisMonth}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 border-b pb-2">
        <Button
          variant={activeTab === 'institutes' ? 'default' : 'ghost'}
          className={activeTab === 'institutes' ? 'bg-purple-600 hover:bg-purple-700' : ''}
          onClick={() => setActiveTab('institutes')}
        >
          <Building2 className="w-4 h-4 mr-2" />
          Institutes ({filteredInstitutes.length})
        </Button>
        <Button
          variant={activeTab === 'independent-teachers' ? 'default' : 'ghost'}
          className={activeTab === 'independent-teachers' ? 'bg-indigo-600 hover:bg-indigo-700' : ''}
          onClick={() => setActiveTab('independent-teachers')}
        >
          <UserCog className="w-4 h-4 mr-2" />
          Independent Teachers ({filteredIndependentTeachers.length})
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder={activeTab === 'institutes' ? "Search institutes by name or referral code..." : "Search teachers by name, email or referral code..."}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Content based on active tab */}
      {activeTab === 'institutes' && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Building2 className="w-5 h-5 text-purple-600" />
                All Institutes ({filteredInstitutes.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {filteredInstitutes.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No institutes found. Institutes will appear here when owners register.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredInstitutes.map((institute) => (
                    <Card key={institute.id} className="overflow-hidden">
                      <CardContent className="p-0">
                        {/* Institute Header */}
                        <div 
                          className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-50"
                          onClick={() => setExpandedInstitute(expandedInstitute === institute.id ? null : institute.id)}
                        >
                          <div className="flex items-center gap-4">
                            <div className={`p-2 rounded-lg ${institute.isActive ? 'bg-green-100' : 'bg-gray-100'}`}>
                              <School className={`w-5 h-5 ${institute.isActive ? 'text-green-600' : 'text-gray-500'}`} />
                            </div>
                            <div>
                              <p className="font-semibold">{institute.name}</p>
                              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                                <span>Referral Code: <strong className="text-purple-600">{institute.referralCode}</strong></span>
                                <span>Created: {formatDate(institute.createdAt)}</span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-6">
                            <div className="text-center">
                              <p className="text-2xl font-bold text-blue-600">{institute.teacherCount}</p>
                              <p className="text-xs text-muted-foreground">Teachers</p>
                            </div>
                            <div className="text-center">
                              <p className="text-2xl font-bold text-green-600">{institute.studentCount}</p>
                              <p className="text-xs text-muted-foreground">Students</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">
                                {institute.classes.length} Classes
                              </Badge>
                              <Badge variant="outline" className="text-xs">
                                {institute.subjects.length} Subjects
                              </Badge>
                              {expandedInstitute === institute.id ? (
                                <ChevronUp className="w-5 h-5 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="w-5 h-5 text-muted-foreground" />
                              )}
                            </div>
                          </div>
                        </div>
                        
                        {/* Expanded View */}
                        {expandedInstitute === institute.id && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            className="border-t bg-gray-50 p-4"
                          >
                            {/* Owner Info */}
                            {institute.owner && (
                              <div className="mb-4 p-3 bg-white rounded-lg border border-purple-200">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                                      <Crown className="w-5 h-5 text-purple-600" />
                                    </div>
                                    <div>
                                      <p className="text-sm text-muted-foreground">Institute Owner</p>
                                      <p className="font-semibold">{institute.owner.name}</p>
                                      <p className="text-sm text-muted-foreground">{institute.owner.email}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-purple-600 border-purple-300 hover:bg-purple-50"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setResetPasswordDialog({
                                          open: true,
                                          userId: institute.owner.id,
                                          userName: institute.owner.name,
                                          userEmail: institute.owner.email,
                                        });
                                      }}
                                    >
                                      <Key className="w-4 h-4 mr-2" />
                                      Reset Password
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-red-600 border-red-300 hover:bg-red-50"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteDialog({
                                          open: true,
                                          instituteId: institute.id,
                                          instituteName: institute.name,
                                        });
                                      }}
                                    >
                                      <Trash2 className="w-4 h-4 mr-2" />
                                      Delete Institute
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* Classes */}
                              <div>
                                <p className="text-sm font-semibold mb-2">Classes</p>
                                <div className="flex flex-wrap gap-2">
                                  {institute.classes.map(cls => (
                                    <Badge key={cls.id} variant="secondary">{cls.name}</Badge>
                                  ))}
                                </div>
                              </div>
                              {/* Subjects */}
                              <div>
                                <p className="text-sm font-semibold mb-2">Subjects</p>
                                <div className="flex flex-wrap gap-2">
                                  {institute.subjects.map(sub => (
                                    <Badge key={sub.id} variant="outline">{sub.name}</Badge>
                                  ))}
                                </div>
                              </div>
                            </div>
                            
                            {/* Teachers List */}
                            {institute.teachers.length > 0 && (
                              <div className="mt-4">
                                <p className="text-sm font-semibold mb-2">Teachers</p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {institute.teachers.map(teacher => (
                                    <div key={teacher.id} className="bg-white p-2 rounded border text-sm flex items-center justify-between">
                                      <div>
                                        <span className="font-medium">{teacher.name}</span>
                                        <span className="text-muted-foreground ml-2">({teacher.email})</span>
                                      </div>
                                      <div className="flex gap-1">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="text-purple-500 hover:text-purple-700 hover:bg-purple-50 h-7 px-2"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setResetPasswordDialog({
                                              open: true,
                                              userId: teacher.id,
                                              userName: teacher.name,
                                              userEmail: teacher.email,
                                            });
                                          }}
                                        >
                                          <Key className="w-3.5 h-3.5" />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 px-2"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDeleteUserDialog({
                                              open: true,
                                              userId: teacher.id,
                                              userName: teacher.name,
                                              userEmail: teacher.email,
                                              userType: 'teacher',
                                            });
                                          }}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            
                            {/* Students Preview */}
                            {institute.students.length > 0 && (
                              <div className="mt-4">
                                <p className="text-sm font-semibold mb-2">Recent Students ({institute.students.length} total)</p>
                                <div className="flex flex-wrap gap-2">
                                  {institute.students.slice(0, 10).map(student => (
                                    <Badge key={student.id} variant="secondary">{student.name}</Badge>
                                  ))}
                                  {institute.students.length > 10 && (
                                    <Badge variant="outline">+{institute.students.length - 10} more</Badge>
                                  )}
                                </div>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {activeTab === 'independent-teachers' && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <UserCog className="w-5 h-5 text-indigo-600" />
                Independent Teachers ({filteredIndependentTeachers.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {filteredIndependentTeachers.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No independent teachers found. Teachers who register independently will appear here.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredIndependentTeachers.map((teacher) => (
                    <Card key={teacher.id} className="overflow-hidden">
                      <CardContent className="p-0">
                        {/* Teacher Header */}
                        <div 
                          className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-50"
                          onClick={() => setExpandedTeacher(expandedTeacher === teacher.id ? null : teacher.id)}
                        >
                          <div className="flex items-center gap-4">
                            <div className="p-2 rounded-lg bg-indigo-100">
                              <UserCog className="w-5 h-5 text-indigo-600" />
                            </div>
                            <div>
                              <p className="font-semibold">{teacher.name}</p>
                              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                                <span>{teacher.email}</span>
                                <span>Referral Code: <strong className="text-indigo-600">{teacher.referralCode}</strong></span>
                                <span>Created: {formatDate(teacher.createdAt)}</span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-6">
                            <div className="text-center">
                              <p className="text-2xl font-bold text-indigo-600">{teacher.classCount}</p>
                              <p className="text-xs text-muted-foreground">Classes</p>
                            </div>
                            <div className="text-center">
                              <p className="text-2xl font-bold text-amber-600">{teacher.subjectCount}</p>
                              <p className="text-xs text-muted-foreground">Subjects</p>
                            </div>
                            <div className="text-center">
                              <p className="text-2xl font-bold text-green-600">{teacher.studentCount}</p>
                              <p className="text-xs text-muted-foreground">Students</p>
                            </div>
                            <div className="flex items-center gap-2">
                              {expandedTeacher === teacher.id ? (
                                <ChevronUp className="w-5 h-5 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="w-5 h-5 text-muted-foreground" />
                              )}
                            </div>
                          </div>
                        </div>
                        
                        {/* Expanded View */}
                        {expandedTeacher === teacher.id && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            className="border-t bg-gray-50 p-4"
                          >
                            {/* Action Buttons */}
                            <div className="mb-4 flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-indigo-600 border-indigo-300 hover:bg-indigo-50"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setResetPasswordDialog({
                                    open: true,
                                    userId: teacher.id,
                                    userName: teacher.name,
                                    userEmail: teacher.email || '',
                                  });
                                }}
                              >
                                <Key className="w-4 h-4 mr-2" />
                                Reset Password
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-red-600 border-red-300 hover:bg-red-50"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteUserDialog({
                                    open: true,
                                    userId: teacher.id,
                                    userName: teacher.name,
                                    userEmail: teacher.email || '',
                                    userType: 'independent_teacher',
                                  });
                                }}
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete Teacher
                              </Button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* Classes */}
                              <div>
                                <p className="text-sm font-semibold mb-2">Classes ({teacher.classes.length})</p>
                                <div className="flex flex-wrap gap-2">
                                  {teacher.classes.map(cls => (
                                    <Badge key={cls.id} variant="secondary">{cls.name}</Badge>
                                  ))}
                                </div>
                              </div>
                              {/* Subjects */}
                              <div>
                                <p className="text-sm font-semibold mb-2">Subjects ({teacher.subjects.length})</p>
                                <div className="flex flex-wrap gap-2">
                                  {teacher.subjects.slice(0, 10).map(sub => (
                                    <Badge key={sub.id} variant="outline">{sub.name}</Badge>
                                  ))}
                                  {teacher.subjects.length > 10 && (
                                    <Badge variant="outline">+{teacher.subjects.length - 10} more</Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            {/* Students List */}
                            {teacher.students.length > 0 && (
                              <div className="mt-4">
                                <p className="text-sm font-semibold mb-2">Students ({teacher.students.length})</p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {teacher.students.map(student => (
                                    <div key={student.id} className="bg-white p-2 rounded border text-sm flex items-center justify-between">
                                      <div>
                                        <span className="font-medium">{student.name}</span>
                                        <span className="text-muted-foreground ml-2">({student.email})</span>
                                      </div>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 px-2"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteUserDialog({
                                            open: true,
                                            userId: student.id,
                                            userName: student.name,
                                            userEmail: student.email,
                                            userType: 'student',
                                          });
                                        }}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {teacher.students.length === 0 && (
                              <div className="mt-4 text-center py-4 text-muted-foreground">
                                No students enrolled yet
                              </div>
                            )}
                          </motion.div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Password Reset Dialog */}
      <Dialog open={resetPasswordDialog?.open} onOpenChange={(open) => !open && setResetPasswordDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-purple-600" />
              Reset Password
            </DialogTitle>
            <DialogDescription>
              Reset password for <strong>{resetPasswordDialog?.userName}</strong> ({resetPasswordDialog?.userEmail})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <div className="flex gap-2">
                <Input
                  id="new-password"
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={generatePassword}
                  title="Generate random password"
                >
                  <Zap className="w-4 h-4" />
                </Button>
                {newPassword && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyToClipboard(newPassword)}
                    title="Copy password"
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Minimum 6 characters. Click ⚡ to generate a random password.
              </p>
            </div>
          </div>
          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setResetPasswordDialog(null);
                setNewPassword('');
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-purple-600 hover:bg-purple-700"
              onClick={handleResetPassword}
              disabled={isResetting || !newPassword || newPassword.length < 6}
            >
              {isResetting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Resetting...
                </>
              ) : (
                <>
                  <Key className="w-4 h-4 mr-2" />
                  Reset Password
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Institute Confirmation Dialog */}
      <AlertDialog open={deleteDialog?.open} onOpenChange={(open) => !open && setDeleteDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              Delete Institute
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteDialog?.instituteName}</strong>?
              <br /><br />
              This will permanently delete:
              <ul className="list-disc list-inside mt-2 text-sm">
                <li>The institute and all its data</li>
                <li>All teachers belonging to this institute</li>
                <li>All students belonging to this institute</li>
                <li>All progress records, test marks, and discipline stars</li>
              </ul>
              <br />
              <span className="text-green-600 font-semibold">Usernames will be available for reuse after deletion.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={handleDeleteInstitute}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Institute
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete User Confirmation Dialog */}
      <AlertDialog open={deleteUserDialog?.open} onOpenChange={(open) => !open && setDeleteUserDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              Delete {deleteUserDialog?.userType === 'independent_teacher' ? 'Independent Teacher' : deleteUserDialog?.userType === 'teacher' ? 'Teacher' : 'Student'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteUserDialog?.userName}</strong> ({deleteUserDialog?.userEmail})?
              <br /><br />
              This will permanently delete:
              <ul className="list-disc list-inside mt-2 text-sm">
                <li>The user account and all associated data</li>
                <li>Progress records and test marks</li>
                <li>Discipline stars and activity logs</li>
                {deleteUserDialog?.userType === 'independent_teacher' && (
                  <li className="text-amber-600">All students enrolled under this teacher</li>
                )}
              </ul>
              <br />
              <span className="text-green-600 font-semibold">The username will be available for reuse after deletion.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={handleDeleteUser}
              disabled={isDeletingUser}
            >
              {isDeletingUser ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete User
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete All Data Confirmation Dialog */}
      <AlertDialog open={showDeleteAllDialog} onOpenChange={setShowDeleteAllDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              ⚠️ RESET ENTIRE DATABASE
            </AlertDialogTitle>
            <AlertDialogDescription>
              <span className="text-red-600 font-bold">This is a DESTRUCTIVE action!</span>
              <br /><br />
              This will permanently delete ALL data from the database:
              <ul className="list-disc list-inside mt-2 text-sm space-y-1">
                <li><strong>{allStudents.length}</strong> users (all students, teachers, institute owners, independent teachers)</li>
                <li><strong>{institutes.length}</strong> institutes</li>
                <li><strong>{allProgress.length}</strong> progress records</li>
                <li>All tests, test marks, discipline stars</li>
                <li>All subjects, announcements, todos</li>
                <li>All streaks and activity logs</li>
              </ul>
              <br />
              <span className="text-green-600 font-semibold">All usernames will be available for reuse after deletion.</span>
              <br /><br />
              <span className="text-amber-600 text-xs">Use this only for testing/reset purposes!</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={handleDeleteAllData}
              disabled={isDeletingAll}
            >
              {isDeletingAll ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deleting All Data...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Yes, Delete Everything
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
