'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/lib/store';
import {
  DollarSign,
  Users,
  TrendingUp,
  Clock,
  Plus,
  Search,
  MessageCircle,
  Download,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  IndianRupee,
  FileText,
  Send,
  X,
  Edit,
  Trash2,
} from 'lucide-react';
import {
  FeeStructure,
  StudentFee,
  FeePayment,
  FeeStats,
  ClassWiseStats,
  setFeeStructure,
  getFeeStructures,
  getStudentFees,
  addFeePayment,
  getStudentPayments,
  updateStudentFee,
  getFeeStats,
  getClassWiseStats,
  syncStudentsWithFees,
  subscribeToFeeStructures,
  subscribeToStudentFees,
  subscribeToPayments,
  generateFeeReceiptMessage,
  generateFeeReminderMessage,
  sendWhatsAppMessage,
} from '@/lib/fee-service';

interface FeeCollectionProps {
  ownerId: string;
  ownerType: 'institute' | 'independent_teacher';
  classes: { id: string; name: string }[];
  students: { id: string; name: string; classId: string; className: string; parentPhone?: string }[];
  instituteName?: string;
}

export function FeeCollection({
  ownerId,
  ownerType,
  classes,
  students,
  instituteName,
}: FeeCollectionProps) {
  const { user } = useAuthStore();
  const { toast } = useToast();

  // State
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [stats, setStats] = useState<FeeStats | null>(null);
  const [classStats, setClassStats] = useState<ClassWiseStats[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);

  // Dialogs
  const [showFeeStructureDialog, setShowFeeStructureDialog] = useState(false);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [showDiscountDialog, setShowDiscountDialog] = useState(false);
  const [showPaymentHistoryDialog, setShowPaymentHistoryDialog] = useState(false);

  // Form data
  const [selectedClassForFee, setSelectedClassForFee] = useState<string>('');
  const [feeAmount, setFeeAmount] = useState<string>('');
  const [selectedStudentFee, setSelectedStudentFee] = useState<StudentFee | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank' | 'cheque' | 'online'>('cash');
  const [transactionId, setTransactionId] = useState<string>('');
  const [paymentNote, setPaymentNote] = useState<string>('');
  const [discountAmount, setDiscountAmount] = useState<string>('');
  const [discountReason, setDiscountReason] = useState<string>('');

  // Payment history
  const [paymentHistory, setPaymentHistory] = useState<FeePayment[]>([]);
  const [allPayments, setAllPayments] = useState<FeePayment[]>([]);

  // Load data
  useEffect(() => {
    loadData();
    
    // Subscribe to real-time updates
    const unsubStructures = subscribeToFeeStructures(ownerId, setFeeStructures);
    const unsubFees = subscribeToStudentFees(ownerId, (fees) => {
      setStudentFees(fees);
      updateStats(fees);
    });
    const unsubPayments = subscribeToPayments(ownerId, setAllPayments);

    return () => {
      unsubStructures();
      unsubFees();
      unsubPayments();
    };
  }, [ownerId]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [structures, fees, feeStats, classWiseStats] = await Promise.all([
        getFeeStructures(ownerId),
        getStudentFees(ownerId),
        getFeeStats(ownerId),
        getClassWiseStats(ownerId),
      ]);

      setFeeStructures(structures);
      setStudentFees(fees);
      setStats(feeStats);
      setClassStats(classWiseStats);

      // If no student fees exist, sync from students
      if (fees.length === 0 && students.length > 0) {
        await handleSyncStudents();
      }
    } catch (error) {
      console.error('Error loading fee data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load fee data',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const updateStats = async (fees: StudentFee[]) => {
    const totalFees = fees.reduce((sum, f) => sum + f.totalFee, 0);
    const totalDiscount = fees.reduce((sum, f) => sum + f.discount, 0);
    const collectedAmount = fees.reduce((sum, f) => sum + f.paidAmount, 0);
    const pendingAmount = fees.reduce((sum, f) => sum + f.pendingAmount, 0);

    setStats({
      totalFees: totalFees - totalDiscount,
      collectedAmount,
      pendingAmount,
      collectionPercentage: totalFees > 0 ? Math.round((collectedAmount / (totalFees - totalDiscount)) * 100) : 0,
      studentCount: fees.length,
      paidCount: fees.filter(f => f.status === 'paid').length,
      partialCount: fees.filter(f => f.status === 'partial').length,
      pendingCount: fees.filter(f => f.status === 'pending').length,
    });

    // Calculate class-wise stats
    const classMap = new Map<string, ClassWiseStats>();
    fees.forEach(fee => {
      if (!classMap.has(fee.classId)) {
        classMap.set(fee.classId, {
          classId: fee.classId,
          className: fee.className,
          totalStudents: 0,
          totalFee: 0,
          collectedAmount: 0,
          pendingAmount: 0,
          collectionPercentage: 0,
        });
      }
      const data = classMap.get(fee.classId)!;
      data.totalStudents++;
      data.totalFee += fee.totalFee - fee.discount;
      data.collectedAmount += fee.paidAmount;
      data.pendingAmount += fee.pendingAmount;
      data.collectionPercentage = data.totalFee > 0 
        ? Math.round((data.collectedAmount / data.totalFee) * 100) 
        : 0;
    });
    setClassStats(Array.from(classMap.values()));
  };

  const handleSyncStudents = async () => {
    try {
      console.log('[FeeCollection] Syncing students:', { ownerId, studentCount: students.length });
      const result = await syncStudentsWithFees(ownerId, students);
      toast({
        title: 'Students Synced',
        description: `Created ${result.created} fee records, updated ${result.updated}`,
      });
      loadData();
    } catch (error: any) {
      console.error('Error syncing students:', error);
      toast({
        title: 'Sync Error',
        description: error.message || 'Failed to sync students',
        variant: 'destructive',
      });
    }
  };

  // Fee Structure handlers
  const handleAddFeeStructure = async () => {
    if (!selectedClassForFee || !feeAmount) {
      toast({
        title: 'Error',
        description: 'Please select class and enter fee amount',
        variant: 'destructive',
      });
      return;
    }

    try {
      const selectedClass = classes.find(c => c.id === selectedClassForFee);
      await setFeeStructure(
        ownerId,
        ownerType,
        selectedClassForFee,
        selectedClass?.name || '',
        Number(feeAmount)
      );

      toast({
        title: 'Success',
        description: 'Fee structure saved successfully',
      });

      setShowFeeStructureDialog(false);
      setSelectedClassForFee('');
      setFeeAmount('');
      loadData();
    } catch (error) {
      console.error('Error saving fee structure:', error);
      toast({
        title: 'Error',
        description: 'Failed to save fee structure',
        variant: 'destructive',
      });
    }
  };

  // Payment handlers
  const handleAddPayment = async () => {
    if (!selectedStudentFee || !paymentAmount || Number(paymentAmount) <= 0) {
      toast({
        title: 'Error',
        description: 'Please enter a valid payment amount',
        variant: 'destructive',
      });
      return;
    }

    try {
      console.log('[FeeCollection] Recording payment:', {
        studentFeeId: selectedStudentFee.id,
        studentId: selectedStudentFee.studentId,
        amount: Number(paymentAmount),
        paymentMode
      });
      
      const payment = await addFeePayment(
        selectedStudentFee.id,
        selectedStudentFee.studentId,
        selectedStudentFee.studentName,
        selectedStudentFee.classId,
        Number(paymentAmount),
        paymentMode,
        user?.id || '',
        user?.name || undefined,
        transactionId || undefined,
        paymentNote || undefined
      );

      toast({
        title: 'Payment Recorded',
        description: `Receipt: ${payment.receiptNumber}`,
      });

      setShowPaymentDialog(false);
      setSelectedStudentFee(null);
      setPaymentAmount('');
      setPaymentMode('cash');
      setTransactionId('');
      setPaymentNote('');
      loadData();
    } catch (error: any) {
      console.error('Error adding payment:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to record payment',
        variant: 'destructive',
      });
    }
  };

  // Discount handlers
  const handleAddDiscount = async () => {
    if (!selectedStudentFee || !discountAmount) {
      toast({
        title: 'Error',
        description: 'Please enter discount amount',
        variant: 'destructive',
      });
      return;
    }

    try {
      await updateStudentFee(selectedStudentFee.id, {
        discount: Number(discountAmount),
        discountReason: discountReason || undefined,
      });

      toast({
        title: 'Discount Applied',
        description: `₹${Number(discountAmount).toLocaleString('en-IN')} discount applied`,
      });

      setShowDiscountDialog(false);
      setSelectedStudentFee(null);
      setDiscountAmount('');
      setDiscountReason('');
      loadData();
    } catch (error) {
      console.error('Error applying discount:', error);
      toast({
        title: 'Error',
        description: 'Failed to apply discount',
        variant: 'destructive',
      });
    }
  };

  // View payment history
  const handleViewPaymentHistory = async (studentFee: StudentFee) => {
    setSelectedStudentFee(studentFee);
    try {
      const payments = await getStudentPayments(studentFee.id);
      setPaymentHistory(payments);
      setShowPaymentHistoryDialog(true);
    } catch (error) {
      console.error('Error loading payment history:', error);
    }
  };

  // WhatsApp handlers
  const handleSendReceipt = (studentFee: StudentFee, payment: FeePayment) => {
    if (!studentFee.parentPhone) {
      toast({
        title: 'No Phone Number',
        description: 'Parent phone number not available',
        variant: 'destructive',
      });
      return;
    }

    const message = generateFeeReceiptMessage(
      studentFee.studentName,
      studentFee.className,
      payment.amount,
      payment.receiptNumber,
      payment.createdAt,
      studentFee.totalFee - studentFee.discount,
      studentFee.paidAmount,
      studentFee.pendingAmount,
      instituteName
    );

    sendWhatsAppMessage(studentFee.parentPhone, message);
  };

  const handleSendReminder = (studentFee: StudentFee) => {
    if (!studentFee.parentPhone) {
      toast({
        title: 'No Phone Number',
        description: 'Parent phone number not available',
        variant: 'destructive',
      });
      return;
    }

    const message = generateFeeReminderMessage(
      studentFee.studentName,
      studentFee.className,
      studentFee.totalFee - studentFee.discount,
      studentFee.paidAmount,
      studentFee.pendingAmount,
      instituteName
    );

    sendWhatsAppMessage(studentFee.parentPhone, message);
  };

  // Filter students
  const filteredStudentFees = studentFees.filter(fee => {
    const matchesSearch = fee.studentName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesClass = selectedClass === 'all' || fee.classId === selectedClass;
    const matchesStatus = selectedStatus === 'all' || fee.status === selectedStatus;
    return matchesSearch && matchesClass && matchesStatus;
  });

  // Get fee structure for a class
  const getFeeForClass = (classId: string): number => {
    const structure = feeStructures.find(s => s.classId === classId);
    return structure?.totalFee || 0;
  };

  // Check if class has fee structure
  const hasFeeStructure = (classId: string): boolean => {
    return feeStructures.some(s => s.classId === classId);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Fees Collection</h2>
          <p className="text-muted-foreground">Manage student fees and payments</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleSyncStudents}>
            <Users className="w-4 h-4 mr-2" />
            Sync Students
          </Button>
          <Button onClick={() => setShowFeeStructureDialog(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Set Fee Structure
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="structure">Fee Structure</TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Fees</p>
                    <p className="text-2xl font-bold text-gray-900">
                      ₹{stats?.totalFees.toLocaleString('en-IN') || 0}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                    <IndianRupee className="w-6 h-6 text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Collected</p>
                    <p className="text-2xl font-bold text-green-600">
                      ₹{stats?.collectedAmount.toLocaleString('en-IN') || 0}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {stats?.collectionPercentage}% collected
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Pending</p>
                    <p className="text-2xl font-bold text-orange-600">
                      ₹{stats?.pendingAmount.toLocaleString('en-IN') || 0}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                    <Clock className="w-6 h-6 text-orange-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Students</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {stats?.studentCount || 0}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                    <Users className="w-6 h-6 text-purple-600" />
                  </div>
                </div>
                <div className="flex gap-2 mt-2 text-xs">
                  <span className="text-green-600">{stats?.paidCount} paid</span>
                  <span className="text-orange-600">{stats?.partialCount} partial</span>
                  <span className="text-red-600">{stats?.pendingCount} pending</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Class-wise Collection */}
          <Card>
            <CardHeader>
              <CardTitle>Class-wise Collection</CardTitle>
            </CardHeader>
            <CardContent>
              {classStats.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No fee data available. Set up fee structures first.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-3 px-4">Class</th>
                        <th className="text-center py-3 px-4">Students</th>
                        <th className="text-right py-3 px-4">Total Fee</th>
                        <th className="text-right py-3 px-4">Collected</th>
                        <th className="text-right py-3 px-4">Pending</th>
                        <th className="text-center py-3 px-4">Progress</th>
                      </tr>
                    </thead>
                    <tbody>
                      {classStats.map((stat) => (
                        <tr key={stat.classId} className="border-b hover:bg-gray-50">
                          <td className="py-3 px-4 font-medium">{stat.className}</td>
                          <td className="py-3 px-4 text-center">{stat.totalStudents}</td>
                          <td className="py-3 px-4 text-right">
                            ₹{stat.totalFee.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right text-green-600">
                            ₹{stat.collectedAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right text-orange-600">
                            ₹{stat.pendingAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-green-500 rounded-full"
                                  style={{ width: `${stat.collectionPercentage}%` }}
                                />
                              </div>
                              <span className="text-sm font-medium w-12 text-right">
                                {stat.collectionPercentage}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Fee Structure Tab */}
        <TabsContent value="structure" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Fee Structure by Class</CardTitle>
                <Button onClick={() => setShowFeeStructureDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Fee
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {feeStructures.length === 0 ? (
                <div className="text-center py-12">
                  <DollarSign className="w-12 h-12 mx-auto text-gray-300 mb-4" />
                  <p className="text-muted-foreground mb-4">
                    No fee structures set up yet
                  </p>
                  <Button onClick={() => setShowFeeStructureDialog(true)}>
                    Set Up Fee Structure
                  </Button>
                </div>
              ) : (
                <div className="grid gap-4">
                  {feeStructures.map((structure) => (
                    <div
                      key={structure.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:shadow-sm transition-shadow"
                    >
                      <div>
                        <h3 className="font-medium">{structure.className}</h3>
                        <p className="text-sm text-muted-foreground">
                          Created {structure.createdAt.toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold text-purple-600">
                          ₹{structure.totalFee.toLocaleString('en-IN')}
                        </p>
                        <p className="text-sm text-muted-foreground">per student/year</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Classes without fee structure */}
              {classes.filter(c => !hasFeeStructure(c.id)).length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-medium text-muted-foreground mb-3">
                    Classes without fee structure:
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {classes
                      .filter(c => !hasFeeStructure(c.id))
                      .map(c => (
                        <Badge key={c.id} variant="outline" className="text-orange-600">
                          {c.name}
                        </Badge>
                      ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Students Tab */}
        <TabsContent value="students" className="space-y-6 mt-6">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search students..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={selectedClass} onValueChange={setSelectedClass}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="All Classes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="partial">Partial</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Students List */}
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b bg-gray-50">
                      <th className="text-left py-3 px-4">Student</th>
                      <th className="text-left py-3 px-4">Class</th>
                      <th className="text-right py-3 px-4">Total Fee</th>
                      <th className="text-right py-3 px-4">Paid</th>
                      <th className="text-right py-3 px-4">Pending</th>
                      <th className="text-center py-3 px-4">Status</th>
                      <th className="text-center py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudentFees.map((fee) => (
                      <tr key={fee.id} className="border-b hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-medium">{fee.studentName}</p>
                            {fee.parentPhone && (
                              <p className="text-xs text-muted-foreground">{fee.parentPhone}</p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">{fee.className}</td>
                        <td className="py-3 px-4 text-right">
                          ₹{(fee.totalFee - fee.discount).toLocaleString('en-IN')}
                          {fee.discount > 0 && (
                            <span className="text-xs text-green-600 ml-1">
                              (-{fee.discount})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right text-green-600">
                          ₹{fee.paidAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right text-orange-600">
                          ₹{fee.pendingAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge
                            variant={
                              fee.status === 'paid'
                                ? 'default'
                                : fee.status === 'partial'
                                ? 'secondary'
                                : 'destructive'
                            }
                            className={
                              fee.status === 'paid'
                                ? 'bg-green-100 text-green-700'
                                : fee.status === 'partial'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-red-100 text-red-700'
                            }
                          >
                            {fee.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedStudentFee(fee);
                                setShowPaymentDialog(true);
                              }}
                              title="Add Payment"
                            >
                              <Plus className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedStudentFee(fee);
                                setShowDiscountDialog(true);
                              }}
                              title="Add Discount"
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleViewPaymentHistory(fee)}
                              title="Payment History"
                            >
                              <FileText className="w-4 h-4" />
                            </Button>
                            {fee.pendingAmount > 0 && fee.parentPhone && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleSendReminder(fee)}
                                title="Send Reminder"
                              >
                                <MessageCircle className="w-4 h-4 text-green-600" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredStudentFees.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  No students found
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Recent Payments</CardTitle>
            </CardHeader>
            <CardContent>
              {allPayments.length === 0 ? (
                <div className="text-center py-12">
                  <DollarSign className="w-12 h-12 mx-auto text-gray-300 mb-4" />
                  <p className="text-muted-foreground">
                    No payments recorded yet
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Record payments from the Students tab
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b bg-gray-50">
                        <th className="text-left py-3 px-4">Date</th>
                        <th className="text-left py-3 px-4">Student</th>
                        <th className="text-left py-3 px-4">Receipt No.</th>
                        <th className="text-right py-3 px-4">Amount</th>
                        <th className="text-center py-3 px-4">Mode</th>
                        <th className="text-center py-3 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allPayments.map((payment) => {
                        const studentFee = studentFees.find(f => f.id === payment.studentFeeId);
                        return (
                          <tr key={payment.id} className="border-b hover:bg-gray-50">
                            <td className="py-3 px-4">
                              <p className="font-medium">
                                {payment.createdAt.toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {payment.createdAt.toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium">{payment.studentName}</p>
                              <p className="text-xs text-muted-foreground">
                                {studentFee?.className || '-'}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="text-sm font-mono">{payment.receiptNumber}</p>
                              {payment.transactionId && (
                                <p className="text-xs text-muted-foreground">
                                  TXN: {payment.transactionId}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <p className="font-bold text-green-600">
                                ₹{payment.amount.toLocaleString('en-IN')}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="outline">{payment.paymentMode.toUpperCase()}</Badge>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-center gap-1">
                                {studentFee?.parentPhone && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleSendReceipt(studentFee, payment)}
                                    title="Send Receipt via WhatsApp"
                                  >
                                    <Send className="w-4 h-4 text-green-600" />
                                  </Button>
                                )}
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
        </TabsContent>
      </Tabs>

      {/* Fee Structure Dialog */}
      <Dialog open={showFeeStructureDialog} onOpenChange={setShowFeeStructureDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set Fee Structure</DialogTitle>
            <DialogDescription>
              Set the annual fee amount for a class
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Select Class</Label>
              <Select value={selectedClassForFee} onValueChange={setSelectedClassForFee}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {hasFeeStructure(c.id) && ' (Update)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Annual Fee Amount (₹)</Label>
              <Input
                type="number"
                placeholder="Enter amount"
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowFeeStructureDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddFeeStructure}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Payment</DialogTitle>
            <DialogDescription>
              Record a fee payment for {selectedStudentFee?.studentName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {selectedStudentFee && (
              <div className="p-4 bg-gray-50 rounded-lg">
                <div className="flex justify-between mb-2">
                  <span className="text-muted-foreground">Total Fee:</span>
                  <span className="font-medium">
                    ₹{(selectedStudentFee.totalFee - selectedStudentFee.discount).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between mb-2">
                  <span className="text-muted-foreground">Paid:</span>
                  <span className="font-medium text-green-600">
                    ₹{selectedStudentFee.paidAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pending:</span>
                  <span className="font-medium text-orange-600">
                    ₹{selectedStudentFee.pendingAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label>Payment Amount (₹)</Label>
              <Input
                type="number"
                placeholder="Enter amount"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Payment Mode</Label>
              <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="bank">Bank Transfer</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(paymentMode === 'upi' || paymentMode === 'bank' || paymentMode === 'online') && (
              <div className="space-y-2">
                <Label>Transaction ID (Optional)</Label>
                <Input
                  placeholder="Enter transaction ID"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label>Note (Optional)</Label>
              <Textarea
                placeholder="Any additional notes"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPaymentDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddPayment}>Record Payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Discount Dialog */}
      <Dialog open={showDiscountDialog} onOpenChange={setShowDiscountDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Discount</DialogTitle>
            <DialogDescription>
              Apply discount for {selectedStudentFee?.studentName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Discount Amount (₹)</Label>
              <Input
                type="number"
                placeholder="Enter discount amount"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Reason (Optional)</Label>
              <Textarea
                placeholder="Reason for discount"
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDiscountDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddDiscount}>Apply Discount</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment History Dialog */}
      <Dialog open={showPaymentHistoryDialog} onOpenChange={setShowPaymentHistoryDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Payment History</DialogTitle>
            <DialogDescription>
              All payments for {selectedStudentFee?.studentName}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-96 overflow-y-auto">
            {paymentHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No payments recorded yet
              </div>
            ) : (
              <div className="space-y-3">
                {paymentHistory.map((payment) => (
                  <div
                    key={payment.id}
                    className="p-4 border rounded-lg hover:bg-gray-50"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="font-medium text-lg text-green-600">
                          ₹{payment.amount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {payment.createdAt.toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline">{payment.paymentMode.toUpperCase()}</Badge>
                        <p className="text-xs text-muted-foreground mt-1">
                          {payment.receiptNumber}
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-between items-center">
                      <div className="text-sm text-muted-foreground">
                        Collected by: {payment.collectedByName || 'Admin'}
                      </div>
                      {selectedStudentFee?.parentPhone && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleSendReceipt(selectedStudentFee, payment)}
                        >
                          <Send className="w-4 h-4 mr-1" />
                          Send Receipt
                        </Button>
                      )}
                    </div>
                    {payment.note && (
                      <p className="text-sm text-muted-foreground mt-2 border-t pt-2">
                        Note: {payment.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPaymentHistoryDialog(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
