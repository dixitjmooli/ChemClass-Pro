'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore, useAppStore } from '@/lib/store';
import {
  Announcement,
  AnnouncementCompletion,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  subscribeToAnnouncementsForTeacher,
  subscribeToAnnouncementCompletions,
  getStudentsForInstitute,
  updateAnnouncementTotalStudents,
  User
} from '@/lib/firebase-service';
import { 
  Plus, 
  Trash2, 
  Edit, 
  Users,
  BookOpen,
  FileText,
  Clock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Send,
  Home,
  MessageSquare,
  FileWarning
} from 'lucide-react';

interface AnnouncementsManagerProps {
  selectedClassId: string | null;
  selectedSubjectId: string | null;
}

export function AnnouncementsManager({ selectedClassId, selectedSubjectId }: AnnouncementsManagerProps) {
  const { user } = useAuthStore();
  const { institute } = useAppStore();
  const { toast } = useToast();

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showCompletionsDialog, setShowCompletionsDialog] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);
  const [completions, setCompletions] = useState<AnnouncementCompletion[]>([]);
  
  const [formType, setFormType] = useState<'homework' | 'message' | 'exam_notice'>('homework');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const getClassName = (classId: string) => {
    return institute?.classes.find(c => c.id === classId)?.name || classId;
  };

  useEffect(() => {
    if (!user?.id) return;
    
    const unsubscribe = subscribeToAnnouncementsForTeacher(
      user.id,
      setAnnouncements,
      selectedClassId || undefined
    );

    return () => unsubscribe();
  }, [user?.id, selectedClassId]);

  useEffect(() => {
    if (!user?.instituteId) return;
    
    getStudentsForInstitute(user.instituteId).then(setStudents);
  }, [user?.instituteId]);

  useEffect(() => {
    if (!selectedAnnouncement) {
      setCompletions([]);
      return;
    }

    const unsubscribe = subscribeToAnnouncementCompletions(
      selectedAnnouncement.id,
      setCompletions
    );

    return () => unsubscribe();
  }, [selectedAnnouncement]);

  const handleSave = async () => {
    if (!user?.id || !selectedClassId) {
      toast({ title: 'Error', description: 'Please select a class first', variant: 'destructive' });
      return;
    }

    if (!formTitle.trim() || !formDescription.trim()) {
      toast({ title: 'Error', description: 'Please fill in all required fields', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateAnnouncement(editingId, {
          title: formTitle,
          description: formDescription,
          dueDate: formDueDate ? new Date(formDueDate) : undefined,
          expiryDate: formExpiryDate ? new Date(formExpiryDate) : undefined
        });
        toast({ title: 'Updated', description: 'Announcement updated successfully' });
      } else {
        await createAnnouncement(user.id, {
          classId: selectedClassId,
          subjectId: selectedSubjectId || undefined,
          type: formType,
          title: formTitle,
          description: formDescription,
          dueDate: formDueDate ? new Date(formDueDate) : undefined,
          expiryDate: formExpiryDate ? new Date(formExpiryDate) : undefined,
          instituteId: user.instituteId,
          independentTeacherId: user.role === 'independent_teacher' ? user.id : undefined
        });
        toast({ title: 'Created', description: 'Announcement created successfully' });
      }

      setFormType('homework');
      setFormTitle('');
      setFormDescription('');
      setFormDueDate('');
      setFormExpiryDate('');
      setEditingId(null);
      setShowCreateDialog(false);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (announcement: Announcement) => {
    setEditingId(announcement.id);
    setFormType(announcement.type);
    setFormTitle(announcement.title);
    setFormDescription(announcement.description);
    setFormDueDate(announcement.dueDate ? new Date(announcement.dueDate).toISOString().split('T')[0] : '');
    setFormExpiryDate(announcement.expiryDate ? new Date(announcement.expiryDate).toISOString().split('T')[0] : '');
    setShowCreateDialog(true);
  };

  const handleDelete = async (announcementId: string) => {
    if (!confirm('Are you sure you want to delete this announcement?')) return;

    try {
      await deleteAnnouncement(announcementId);
      toast({ title: 'Deleted', description: 'Announcement deleted successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleViewCompletions = (announcement: Announcement) => {
    setSelectedAnnouncement(announcement);
    setShowCompletionsDialog(true);
  };

  const getTypeInfo = (type: string) => {
    switch (type) {
      case 'homework':
        return { icon: Home, color: 'text-blue-600', bgColor: 'bg-blue-100', label: 'Homework' };
      case 'message':
        return { icon: MessageSquare, color: 'text-green-600', bgColor: 'bg-green-100', label: 'Message' };
      case 'exam_notice':
        return { icon: FileWarning, color: 'text-red-600', bgColor: 'bg-red-100', label: 'Exam Notice' };
      default:
        return { icon: FileText, color: 'text-gray-600', bgColor: 'bg-gray-100', label: 'Announcement' };
    }
  };

  const formatDate = (date: Date | undefined) => {
    if (!date) return '';
    return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const getDaysUntilDue = (dueDate: Date | undefined) => {
    if (!dueDate) return null;
    const now = new Date();
    const due = new Date(dueDate);
    return Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  };

  const filteredAnnouncements = selectedClassId 
    ? announcements.filter(a => a.classId === selectedClassId)
    : announcements;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-600" />
            Homework & Announcements
          </h2>
          <p className="text-sm text-muted-foreground">
            {selectedClassId ? `For ${getClassName(selectedClassId)}` : 'Select a class to manage'}
          </p>
        </div>
        <Button 
          onClick={() => {
            setEditingId(null);
            setFormType('homework');
            setFormTitle('');
            setFormDescription('');
            setFormDueDate('');
            setFormExpiryDate('');
            setShowCreateDialog(true);
          }}
          disabled={!selectedClassId}
          className="min-h-[44px]"
        >
          <Plus className="w-4 h-4 mr-2" />
          New Announcement
        </Button>
      </div>

      {!selectedClassId ? (
        <Card>
          <CardContent className="py-8 text-center">
            <BookOpen className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <p className="text-muted-foreground">Select a class to manage announcements</p>
          </CardContent>
        </Card>
      ) : filteredAnnouncements.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <FileText className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <p className="text-muted-foreground">No announcements yet</p>
            <p className="text-sm text-muted-foreground mt-1">Create your first announcement</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredAnnouncements.map((announcement) => {
            const typeInfo = getTypeInfo(announcement.type);
            const TypeIcon = typeInfo.icon;
            const daysUntilDue = getDaysUntilDue(announcement.dueDate);
            
            return (
              <Card key={announcement.id} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Badge className={typeInfo.bgColor + ' ' + typeInfo.color}>
                          <TypeIcon className="w-3 h-3 mr-1" />
                          {typeInfo.label}
                        </Badge>
                        <span className="font-medium truncate">{announcement.title}</span>
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-2">{announcement.description}</p>
                      {announcement.dueDate && (
                        <p className={"text-xs mt-2 " + (daysUntilDue !== null && daysUntilDue <= 2 ? "text-red-600 font-medium" : "text-muted-foreground")}>
                          Due: {formatDate(announcement.dueDate)}
                          {daysUntilDue !== null && daysUntilDue > 0 && ` (${daysUntilDue} days)`}
                          {daysUntilDue === 0 && ' (Today)'}
                          {daysUntilDue !== null && daysUntilDue < 0 && ' (Overdue)'}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {announcement.type === 'homework' && (
                        <Button variant="ghost" size="sm" onClick={() => handleViewCompletions(announcement)} className="min-h-[44px]">
                          <Users className="w-4 h-4 mr-1" />
                          {announcement.completionCount || 0}/{announcement.totalStudents || 0}
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => handleEdit(announcement)} className="min-h-[44px]">
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(announcement.id)} className="min-h-[44px] text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Announcement' : 'New Announcement'}</DialogTitle>
            <DialogDescription>Create a homework, message, or exam notice</DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={formType} onValueChange={(v) => setFormType(v as any)}>
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="homework">Homework</SelectItem>
                  <SelectItem value="message">Message</SelectItem>
                  <SelectItem value="exam_notice">Exam Notice</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Title *</Label>
              <Input placeholder="Title" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} className="min-h-[44px]" />
            </div>

            <div className="space-y-2">
              <Label>Description *</Label>
              <Textarea placeholder="Details..." value={formDescription} onChange={(e) => setFormDescription(e.target.value)} rows={4} />
            </div>

            {formType === 'homework' && (
              <div className="space-y-2">
                <Label>Due Date</Label>
                <Input type="date" value={formDueDate} onChange={(e) => setFormDueDate(e.target.value)} className="min-h-[44px]" />
              </div>
            )}

            <div className="space-y-2">
              <Label>Expiry Date (Optional)</Label>
              <Input type="date" value={formExpiryDate} onChange={(e) => setFormExpiryDate(e.target.value)} className="min-h-[44px]" />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)} className="min-h-[44px]">Cancel</Button>
            <Button onClick={handleSave} disabled={saving} className="min-h-[44px]">
              {saving ? <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" /> : <Send className="w-4 h-4 mr-2" />}
              {editingId ? 'Update' : 'Send'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showCompletionsDialog} onOpenChange={setShowCompletionsDialog}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader>
            <DialogTitle>Completion Status</DialogTitle>
            <DialogDescription>{selectedAnnouncement?.title}</DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="p-4 bg-purple-50 rounded-lg">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium">Completion Rate</span>
                <span className="text-lg font-bold text-purple-600">
                  {selectedAnnouncement?.completionCount || 0}/{selectedAnnouncement?.totalStudents || students.length}
                </span>
              </div>
              <Progress value={((selectedAnnouncement?.completionCount || 0) / Math.max(selectedAnnouncement?.totalStudents || students.length, 1)) * 100} className="h-2" />
            </div>

            <div>
              <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600" />
                Completed ({completions.length})
              </h4>
              {completions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No completions yet</p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {completions.map((c) => (
                    <div key={c.id} className="p-2 bg-green-50 rounded text-sm">{c.studentName}</div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-600" />
                Pending ({(selectedAnnouncement?.totalStudents || students.length) - completions.length})
              </h4>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {students.filter(s => !completions.some(c => c.studentId === s.id)).map((s) => (
                  <div key={s.id} className="p-2 bg-orange-50 rounded text-sm">{s.name}</div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setShowCompletionsDialog(false)} className="min-h-[44px]">Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
