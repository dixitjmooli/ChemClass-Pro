// Fee Collection Service for ChemClass Pro
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  onSnapshot,
  query,
  where,
  Timestamp,
  orderBy
} from 'firebase/firestore';
import { db } from './firebase';

// ==================== FEE TYPES ====================

export interface FeeStructure {
  id: string;
  ownerId: string;
  ownerType: 'institute' | 'independent_teacher';
  classId: string;
  className: string;
  totalFee: number;
  createdAt: Date;
  updatedAt?: Date;
}

export interface StudentFee {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  ownerId: string;
  totalFee: number;
  paidAmount: number;
  pendingAmount: number;
  discount: number;
  discountReason?: string;
  status: 'paid' | 'partial' | 'pending';
  parentPhone?: string;
  createdAt: Date;
  updatedAt?: Date;
}

export interface FeePayment {
  id: string;
  studentFeeId: string;
  studentId: string;
  studentName: string;
  classId: string;
  amount: number;
  paymentMode: 'cash' | 'upi' | 'bank' | 'cheque' | 'online';
  receiptNumber: string;
  transactionId?: string;
  note?: string;
  collectedBy: string;
  collectedByName?: string;
  createdAt: Date;
}

export interface FeeStats {
  totalFees: number;
  collectedAmount: number;
  pendingAmount: number;
  collectionPercentage: number;
  studentCount: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
}

export interface ClassWiseStats {
  classId: string;
  className: string;
  totalStudents: number;
  totalFee: number;
  collectedAmount: number;
  pendingAmount: number;
  collectionPercentage: number;
}

// Collection names
const COLLECTIONS = {
  FEE_STRUCTURES: 'feeStructures',
  STUDENT_FEES: 'studentFees',
  FEE_PAYMENTS: 'feePayments',
  USERS: 'users'
};

// Helper to safely convert to Date
const toDate = (value: unknown): Date => {
  if (!value) return new Date();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  return new Date();
};

// Generate receipt number
const generateReceiptNumber = (): string => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `RCP-${year}${month}-${random}`;
};

// ==================== FEE STRUCTURE FUNCTIONS ====================

// Create or update fee structure for a class
export const setFeeStructure = async (
  ownerId: string,
  ownerType: 'institute' | 'independent_teacher',
  classId: string,
  className: string,
  totalFee: number
): Promise<FeeStructure> => {
  // Check if fee structure already exists for this class
  const structuresRef = collection(db, COLLECTIONS.FEE_STRUCTURES);
  const q = query(
    structuresRef, 
    where('ownerId', '==', ownerId), 
    where('classId', '==', classId)
  );
  const snapshot = await getDocs(q);

  if (!snapshot.empty) {
    // Update existing
    const existingDoc = snapshot.docs[0];
    const existingId = existingDoc.id;
    
    await updateDoc(doc(db, COLLECTIONS.FEE_STRUCTURES, existingId), {
      totalFee,
      className,
      updatedAt: Timestamp.now()
    });

    return {
      id: existingId,
      ownerId,
      ownerType,
      classId,
      className,
      totalFee,
      createdAt: toDate(existingDoc.data().createdAt),
      updatedAt: new Date()
    };
  }

  // Create new
  const feeStructureRef = doc(collection(db, COLLECTIONS.FEE_STRUCTURES));
  const feeStructure: FeeStructure = {
    id: feeStructureRef.id,
    ownerId,
    ownerType,
    classId,
    className,
    totalFee,
    createdAt: new Date()
  };

  await setDoc(feeStructureRef, {
    ...feeStructure,
    createdAt: Timestamp.now()
  });

  return feeStructure;
};

// Get all fee structures for an owner
export const getFeeStructures = async (ownerId: string): Promise<FeeStructure[]> => {
  const structuresRef = collection(db, COLLECTIONS.FEE_STRUCTURES);
  const q = query(structuresRef, where('ownerId', '==', ownerId));
  const snapshot = await getDocs(q);

  return snapshot.docs.map(doc => ({
    id: doc.id,
    ownerId: doc.data().ownerId,
    ownerType: doc.data().ownerType,
    classId: doc.data().classId,
    className: doc.data().className,
    totalFee: doc.data().totalFee,
    createdAt: toDate(doc.data().createdAt),
    updatedAt: doc.data().updatedAt ? toDate(doc.data().updatedAt) : undefined
  }));
};

// Subscribe to fee structures
export const subscribeToFeeStructures = (
  ownerId: string,
  callback: (structures: FeeStructure[]) => void
): (() => void) => {
  const structuresRef = collection(db, COLLECTIONS.FEE_STRUCTURES);
  const q = query(structuresRef, where('ownerId', '==', ownerId));

  return onSnapshot(q, (snapshot) => {
    const structures = snapshot.docs.map(doc => ({
      id: doc.id,
      ownerId: doc.data().ownerId,
      ownerType: doc.data().ownerType,
      classId: doc.data().classId,
      className: doc.data().className,
      totalFee: doc.data().totalFee,
      createdAt: toDate(doc.data().createdAt),
      updatedAt: doc.data().updatedAt ? toDate(doc.data().updatedAt) : undefined
    }));
    callback(structures);
  });
};

// Delete fee structure
export const deleteFeeStructure = async (structureId: string): Promise<void> => {
  await deleteDoc(doc(db, COLLECTIONS.FEE_STRUCTURES, structureId));
};

// ==================== STUDENT FEE FUNCTIONS ====================

// Initialize student fee (auto-creates when fee structure exists)
export const initializeStudentFee = async (
  studentId: string,
  studentName: string,
  classId: string,
  className: string,
  ownerId: string,
  parentPhone?: string
): Promise<StudentFee> => {
  console.log('[initializeStudentFee] Called with:', { studentId, studentName, classId, className, ownerId, parentPhone });
  
  // Validate inputs
  if (!studentId || !studentName || !classId || !ownerId) {
    throw new Error('Missing required fields: studentId, studentName, classId, or ownerId');
  }
  
  // Check if student fee already exists
  const feesRef = collection(db, COLLECTIONS.STUDENT_FEES);
  const q = query(
    feesRef, 
    where('studentId', '==', studentId), 
    where('classId', '==', classId)
  );
  const snapshot = await getDocs(q);

  if (!snapshot.empty) {
    // Return existing, but update parentPhone if missing and provided
    const existingDoc = snapshot.docs[0];
    const existingData = existingDoc.data();
    console.log('[initializeStudentFee] Found existing fee record');
    
    // Update parentPhone if it's missing and we have it now
    if (!existingData.parentPhone && parentPhone) {
      console.log('[initializeStudentFee] Updating missing parentPhone');
      await updateDoc(doc(db, COLLECTIONS.STUDENT_FEES, existingDoc.id), {
        parentPhone: parentPhone
      });
    }
    
    return {
      id: existingDoc.id,
      ...existingData,
      parentPhone: existingData.parentPhone || parentPhone,
      createdAt: toDate(existingData.createdAt),
      updatedAt: existingData.updatedAt ? toDate(existingData.updatedAt) : undefined
    } as StudentFee;
  }

  // Get fee structure for this class
  const structuresRef = collection(db, COLLECTIONS.FEE_STRUCTURES);
  const structureQ = query(
    structuresRef, 
    where('ownerId', '==', ownerId), 
    where('classId', '==', classId)
  );
  const structureSnapshot = await getDocs(structureQ);

  const totalFee = structureSnapshot.empty ? 0 : structureSnapshot.docs[0].data().totalFee;
  console.log('[initializeStudentFee] Fee structure found:', !structureSnapshot.empty, 'totalFee:', totalFee);

  const studentFeeRef = doc(collection(db, COLLECTIONS.STUDENT_FEES));
  const studentFee: StudentFee = {
    id: studentFeeRef.id,
    studentId,
    studentName,
    classId,
    className,
    ownerId,
    totalFee,
    paidAmount: 0,
    pendingAmount: totalFee,
    discount: 0,
    status: totalFee > 0 ? 'pending' : 'paid',
    parentPhone,
    createdAt: new Date()
  };

  // Build the data object, excluding undefined values
  const feeData: Record<string, any> = {
    id: studentFeeRef.id,
    studentId,
    studentName,
    classId,
    className,
    ownerId,
    totalFee,
    paidAmount: 0,
    pendingAmount: totalFee,
    discount: 0,
    status: totalFee > 0 ? 'pending' : 'paid',
    createdAt: Timestamp.now()
  };
  
  // Only include parentPhone if it has a valid value
  if (parentPhone !== undefined && parentPhone !== null && parentPhone !== '') {
    feeData.parentPhone = parentPhone;
  }

  await setDoc(studentFeeRef, feeData);

  console.log('[initializeStudentFee] Created new fee record:', studentFeeRef.id);
  return studentFee;
};

// Get all student fees for an owner
export const getStudentFees = async (ownerId: string): Promise<StudentFee[]> => {
  const feesRef = collection(db, COLLECTIONS.STUDENT_FEES);
  const q = query(feesRef, where('ownerId', '==', ownerId));
  const snapshot = await getDocs(q);

  return snapshot.docs.map(doc => ({
    id: doc.id,
    studentId: doc.data().studentId,
    studentName: doc.data().studentName,
    classId: doc.data().classId,
    className: doc.data().className,
    ownerId: doc.data().ownerId,
    totalFee: doc.data().totalFee,
    paidAmount: doc.data().paidAmount,
    pendingAmount: doc.data().pendingAmount,
    discount: doc.data().discount,
    discountReason: doc.data().discountReason,
    status: doc.data().status,
    parentPhone: doc.data().parentPhone,
    createdAt: toDate(doc.data().createdAt),
    updatedAt: doc.data().updatedAt ? toDate(doc.data().updatedAt) : undefined
  }));
};

// Subscribe to student fees
export const subscribeToStudentFees = (
  ownerId: string,
  callback: (fees: StudentFee[]) => void
): (() => void) => {
  const feesRef = collection(db, COLLECTIONS.STUDENT_FEES);
  const q = query(feesRef, where('ownerId', '==', ownerId));

  return onSnapshot(q, (snapshot) => {
    const fees = snapshot.docs.map(doc => ({
      id: doc.id,
      studentId: doc.data().studentId,
      studentName: doc.data().studentName,
      classId: doc.data().classId,
      className: doc.data().className,
      ownerId: doc.data().ownerId,
      totalFee: doc.data().totalFee,
      paidAmount: doc.data().paidAmount,
      pendingAmount: doc.data().pendingAmount,
      discount: doc.data().discount,
      discountReason: doc.data().discountReason,
      status: doc.data().status,
      parentPhone: doc.data().parentPhone,
      createdAt: toDate(doc.data().createdAt),
      updatedAt: doc.data().updatedAt ? toDate(doc.data().updatedAt) : undefined
    }));
    callback(fees);
  });
};

// Update student fee (for discount)
export const updateStudentFee = async (
  studentFeeId: string,
  data: { discount?: number; discountReason?: string; totalFee?: number }
): Promise<void> => {
  const feeRef = doc(db, COLLECTIONS.STUDENT_FEES, studentFeeId);
  const feeDoc = await getDoc(feeRef);
  
  if (!feeDoc.exists()) throw new Error('Student fee not found');

  const currentData = feeDoc.data();
  const newTotalFee = data.totalFee ?? currentData.totalFee;
  const newDiscount = data.discount ?? currentData.discount;
  const adjustedFee = newTotalFee - newDiscount;
  const newPendingAmount = adjustedFee - currentData.paidAmount;

  let status: 'paid' | 'partial' | 'pending' = 'pending';
  if (newPendingAmount <= 0) status = 'paid';
  else if (currentData.paidAmount > 0) status = 'partial';

  // Build update data, excluding undefined values
  const updateData: Record<string, any> = {
    totalFee: newTotalFee,
    pendingAmount: Math.max(0, newPendingAmount),
    status,
    updatedAt: Timestamp.now()
  };
  
  // Only include fields that have valid values
  if (data.discount !== undefined) {
    updateData.discount = data.discount;
  }
  if (data.discountReason !== undefined && data.discountReason !== null && data.discountReason !== '') {
    updateData.discountReason = data.discountReason;
  }
  if (data.totalFee !== undefined) {
    updateData.totalFee = data.totalFee;
  }

  await updateDoc(feeRef, updateData);
};

// ==================== FEE PAYMENT FUNCTIONS ====================

// Add a payment
export const addFeePayment = async (
  studentFeeId: string,
  studentId: string,
  studentName: string,
  classId: string,
  amount: number,
  paymentMode: 'cash' | 'upi' | 'bank' | 'cheque' | 'online',
  collectedBy: string,
  collectedByName?: string,
  transactionId?: string,
  note?: string
): Promise<FeePayment> => {
  // Get current student fee
  const feeRef = doc(db, COLLECTIONS.STUDENT_FEES, studentFeeId);
  const feeDoc = await getDoc(feeRef);
  
  if (!feeDoc.exists()) throw new Error('Student fee record not found');

  const feeData = feeDoc.data();
  const newPaidAmount = feeData.paidAmount + amount;
  const newPendingAmount = feeData.totalFee - feeData.discount - newPaidAmount;

  let status: 'paid' | 'partial' | 'pending' = 'pending';
  if (newPendingAmount <= 0) status = 'paid';
  else if (newPaidAmount > 0) status = 'partial';

  // Create payment record
  const paymentRef = doc(collection(db, COLLECTIONS.FEE_PAYMENTS));
  const receiptNumber = generateReceiptNumber();
  
  // Build payment data, excluding undefined values
  const paymentData: Record<string, any> = {
    id: paymentRef.id,
    studentFeeId,
    studentId,
    studentName,
    classId,
    amount,
    paymentMode,
    receiptNumber,
    collectedBy,
    createdAt: Timestamp.now()
  };
  
  // Only include optional fields if they have valid values
  if (transactionId !== undefined && transactionId !== null && transactionId !== '') {
    paymentData.transactionId = transactionId;
  }
  if (note !== undefined && note !== null && note !== '') {
    paymentData.note = note;
  }
  if (collectedByName !== undefined && collectedByName !== null && collectedByName !== '') {
    paymentData.collectedByName = collectedByName;
  }

  await setDoc(paymentRef, paymentData);
  
  const payment: FeePayment = {
    id: paymentRef.id,
    studentFeeId,
    studentId,
    studentName,
    classId,
    amount,
    paymentMode,
    receiptNumber,
    transactionId,
    note,
    collectedBy,
    collectedByName,
    createdAt: new Date()
  };

  // Update student fee
  await updateDoc(feeRef, {
    paidAmount: newPaidAmount,
    pendingAmount: Math.max(0, newPendingAmount),
    status,
    updatedAt: Timestamp.now()
  });

  return payment;
};

// Get payments for a student
export const getStudentPayments = async (studentFeeId: string): Promise<FeePayment[]> => {
  const paymentsRef = collection(db, COLLECTIONS.FEE_PAYMENTS);
  const q = query(
    paymentsRef, 
    where('studentFeeId', '==', studentFeeId)
  );
  const snapshot = await getDocs(q);

  const payments = snapshot.docs.map(doc => ({
    id: doc.id,
    studentFeeId: doc.data().studentFeeId,
    studentId: doc.data().studentId,
    studentName: doc.data().studentName,
    classId: doc.data().classId,
    amount: doc.data().amount,
    paymentMode: doc.data().paymentMode,
    receiptNumber: doc.data().receiptNumber,
    transactionId: doc.data().transactionId,
    note: doc.data().note,
    collectedBy: doc.data().collectedBy,
    collectedByName: doc.data().collectedByName,
    createdAt: toDate(doc.data().createdAt)
  }));
  
  // Sort by createdAt desc client-side to avoid index requirement
  return payments.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
};

// Get all payments for an owner
export const getAllPayments = async (ownerId: string): Promise<FeePayment[]> => {
  // First get all student fees for this owner
  const feesRef = collection(db, COLLECTIONS.STUDENT_FEES);
  const feesQ = query(feesRef, where('ownerId', '==', ownerId));
  const feesSnapshot = await getDocs(feesQ);
  
  const studentFeeIds = feesSnapshot.docs.map(doc => doc.id);
  
  if (studentFeeIds.length === 0) return [];

  // Get all payments for these student fees
  const paymentsRef = collection(db, COLLECTIONS.FEE_PAYMENTS);
  const payments: FeePayment[] = [];
  
  // Firestore doesn't support more than 10 items in 'in' query, so we batch
  for (let i = 0; i < studentFeeIds.length; i += 10) {
    const batch = studentFeeIds.slice(i, i + 10);
    const q = query(
      paymentsRef, 
      where('studentFeeId', 'in', batch),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    
    snapshot.docs.forEach(doc => {
      payments.push({
        id: doc.id,
        studentFeeId: doc.data().studentFeeId,
        studentId: doc.data().studentId,
        studentName: doc.data().studentName,
        classId: doc.data().classId,
        amount: doc.data().amount,
        paymentMode: doc.data().paymentMode,
        receiptNumber: doc.data().receiptNumber,
        transactionId: doc.data().transactionId,
        note: doc.data().note,
        collectedBy: doc.data().collectedBy,
        collectedByName: doc.data().collectedByName,
        createdAt: toDate(doc.data().createdAt)
      });
    });
  }

  // Sort by createdAt desc
  return payments.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
};

// Subscribe to payments
export const subscribeToPayments = (
  ownerId: string,
  callback: (payments: FeePayment[]) => void
): (() => void) => {
  const paymentsRef = collection(db, COLLECTIONS.FEE_PAYMENTS);
  
  return onSnapshot(paymentsRef, async (snapshot) => {
    // Get all student fee IDs for this owner
    const feesRef = collection(db, COLLECTIONS.STUDENT_FEES);
    const feesQ = query(feesRef, where('ownerId', '==', ownerId));
    const feesSnapshot = await getDocs(feesQ);
    const ownerFeeIds = new Set(feesSnapshot.docs.map(doc => doc.id));

    const payments = snapshot.docs
      .map(doc => ({
        id: doc.id,
        studentFeeId: doc.data().studentFeeId,
        studentId: doc.data().studentId,
        studentName: doc.data().studentName,
        classId: doc.data().classId,
        amount: doc.data().amount,
        paymentMode: doc.data().paymentMode,
        receiptNumber: doc.data().receiptNumber,
        transactionId: doc.data().transactionId,
        note: doc.data().note,
        collectedBy: doc.data().collectedBy,
        collectedByName: doc.data().collectedByName,
        createdAt: toDate(doc.data().createdAt)
      }))
      .filter(p => ownerFeeIds.has(p.studentFeeId))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    callback(payments);
  });
};

// ==================== STATISTICS FUNCTIONS ====================

// Get fee statistics
export const getFeeStats = async (ownerId: string): Promise<FeeStats> => {
  const fees = await getStudentFees(ownerId);

  const totalFees = fees.reduce((sum, f) => sum + f.totalFee, 0);
  const collectedAmount = fees.reduce((sum, f) => sum + f.paidAmount, 0);
  const pendingAmount = fees.reduce((sum, f) => sum + f.pendingAmount, 0);
  const totalDiscount = fees.reduce((sum, f) => sum + f.discount, 0);

  return {
    totalFees: totalFees - totalDiscount,
    collectedAmount,
    pendingAmount,
    collectionPercentage: totalFees > 0 ? Math.round((collectedAmount / (totalFees - totalDiscount)) * 100) : 0,
    studentCount: fees.length,
    paidCount: fees.filter(f => f.status === 'paid').length,
    partialCount: fees.filter(f => f.status === 'partial').length,
    pendingCount: fees.filter(f => f.status === 'pending').length
  };
};

// Get class-wise statistics
export const getClassWiseStats = async (ownerId: string): Promise<ClassWiseStats[]> => {
  const fees = await getStudentFees(ownerId);
  const structures = await getFeeStructures(ownerId);

  // Group by class
  const classMap = new Map<string, { 
    students: number; 
    totalFee: number; 
    collectedAmount: number; 
    pendingAmount: number;
    className: string;
  }>();

  for (const fee of fees) {
    if (!classMap.has(fee.classId)) {
      classMap.set(fee.classId, {
        students: 0,
        totalFee: 0,
        collectedAmount: 0,
        pendingAmount: 0,
        className: fee.className
      });
    }

    const classData = classMap.get(fee.classId)!;
    classData.students++;
    classData.totalFee += fee.totalFee - fee.discount;
    classData.collectedAmount += fee.paidAmount;
    classData.pendingAmount += fee.pendingAmount;
  }

  const stats: ClassWiseStats[] = [];
  classMap.forEach((data, classId) => {
    stats.push({
      classId,
      className: data.className,
      totalStudents: data.students,
      totalFee: data.totalFee,
      collectedAmount: data.collectedAmount,
      pendingAmount: data.pendingAmount,
      collectionPercentage: data.totalFee > 0 
        ? Math.round((data.collectedAmount / data.totalFee) * 100) 
        : 0
    });
  });

  return stats;
};

// ==================== WHATSAPP MESSAGE FUNCTIONS ====================

// Generate fee receipt message for WhatsApp
export const generateFeeReceiptMessage = (
  studentName: string,
  className: string,
  amountPaid: number,
  receiptNumber: string,
  paymentDate: Date,
  totalFee: number,
  paidAmount: number,
  pendingAmount: number,
  instituteName?: string
): string => {
  const dateStr = paymentDate.toLocaleDateString('en-IN', { 
    day: 'numeric', 
    month: 'long', 
    year: 'numeric' 
  });

  return `🏫 *${instituteName || 'ChemClass Pro'} - Fee Receipt*

Dear Parent,

We have received fee payment:

👤 Student: ${studentName}
📚 Class: ${className}
💰 Amount Paid: ₹${amountPaid.toLocaleString('en-IN')}
📅 Date: ${dateStr}
🧾 Receipt No: ${receiptNumber}

📊 Fee Summary:
• Total Fee: ₹${totalFee.toLocaleString('en-IN')}
• Paid: ₹${paidAmount.toLocaleString('en-IN')}
• Remaining: ₹${pendingAmount.toLocaleString('en-IN')}

Thank you for your payment! 🙏

- ${instituteName || 'ChemClass Pro'}`;
};

// Generate fee reminder message for WhatsApp
export const generateFeeReminderMessage = (
  studentName: string,
  className: string,
  totalFee: number,
  paidAmount: number,
  pendingAmount: number,
  instituteName?: string
): string => {
  return `🏫 *${instituteName || 'ChemClass Pro'} - Fee Reminder*

Dear Parent,

This is a gentle reminder regarding the pending fee for your ward.

👤 Student: ${studentName}
📚 Class: ${className}

📊 Fee Details:
• Total Fee: ₹${totalFee.toLocaleString('en-IN')}
• Paid: ₹${paidAmount.toLocaleString('en-IN')}
• Pending: ₹${pendingAmount.toLocaleString('en-IN')}

Kindly clear the pending amount at your earliest convenience.

For any queries, please contact us.

Thank you! 🙏

- ${instituteName || 'ChemClass Pro'}`;
};

// Open WhatsApp with message
export const sendWhatsAppMessage = (phone: string, message: string): void => {
  // Clean phone number (remove spaces, dashes, etc.)
  const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');
  
  // Add country code if not present
  const formattedPhone = cleanPhone.startsWith('+') 
    ? cleanPhone.substring(1) 
    : cleanPhone.startsWith('91') 
      ? cleanPhone 
      : `91${cleanPhone}`;

  // Encode message for URL
  const encodedMessage = encodeURIComponent(message);
  
  // Open WhatsApp
  window.open(`https://wa.me/${formattedPhone}?text=${encodedMessage}`, '_blank');
};

// ==================== SYNC STUDENTS WITH FEES ====================

// Sync all students with fee records based on fee structures
export const syncStudentsWithFees = async (
  ownerId: string,
  students: { id: string; name: string; classId: string; className: string; parentPhone?: string }[]
): Promise<{ created: number; updated: number }> => {
  console.log('[syncStudentsWithFees] Starting sync with:', { ownerId, studentCount: students.length });
  
  if (!students || students.length === 0) {
    console.log('[syncStudentsWithFees] No students to sync');
    return { created: 0, updated: 0 };
  }

  let created = 0;
  let updated = 0;
  const errors: string[] = [];

  for (const student of students) {
    try {
      console.log('[syncStudentsWithFees] Processing student:', student.id, student.name);
      
      const result = await initializeStudentFee(
        student.id,
        student.name,
        student.classId,
        student.className,
        ownerId,
        student.parentPhone
      );
      
      if (result.createdAt.getTime() > Date.now() - 5000) {
        created++;
      } else {
        updated++;
      }
    } catch (error: any) {
      console.error('[syncStudentsWithFees] Error for student:', student.id, error);
      errors.push(`${student.name}: ${error.message || 'Unknown error'}`);
    }
  }

  if (errors.length > 0) {
    console.error('[syncStudentsWithFees] Errors occurred:', errors);
    throw new Error(`Sync completed with errors: ${errors.join('; ')}`);
  }

  console.log('[syncStudentsWithFees] Completed:', { created, updated });
  return { created, updated };
};
