import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isMemberFormEmailSent,
  sortMembersList,
  calculateEventFinancials,
} from './finance';
import { calculateStaffAnnualSummary } from './staff';
import { Member, EventItem, EventBooking, CashTransaction, StaffMember } from '../types';

const baseMember: Member = {
  id: 'm1',
  childName: 'Lorenzo Rossi',
  birthDate: '2016-05-10',
  birthPlace: 'Carrara',
  group: '6-11',
  childFiscalCode: 'RSSLNZ16E10B832X',
  childAddress: 'Via Roma 1',
  parentName: 'Marco Rossi',
  parentFiscalCode: 'RSSMRC80A01B832Y',
  parentPhone: '3331234567',
  parentEmail: 'marco.rossi@example.com',
  membershipCardNumber: '2026-001',
  insuranceType: 'Base',
  cardIssueDate: '2026-01-10',
  expiryDate: '2026-08-31',
  isPaid: true,
  photoConsent: true,
  allergies: 'Nessuna',
  notesConditions: '',
  formSignedAndArchived: false,
};

describe('Member form email & signed status helpers', () => {
  it('detects when form email has been sent via signedFormEmailSent or signedFormSentAt', () => {
    assert.equal(isMemberFormEmailSent(baseMember), false);

    assert.equal(
      isMemberFormEmailSent({ ...baseMember, signedFormEmailSent: true }),
      true
    );

    assert.equal(
      isMemberFormEmailSent({ ...baseMember, signedFormSentAt: '2026-02-01T10:00:00.000Z' }),
      true
    );

    assert.equal(
      isMemberFormEmailSent({
        ...baseMember,
        signedFormEmailSent: false,
        signedFormSentAt: undefined,
      }),
      false
    );
  });

  it('tracks both signedFormEmailSent and formSignedAndArchived independently', () => {
    const emailSentOnly: Member = {
      ...baseMember,
      signedFormEmailSent: true,
      formSignedAndArchived: false,
    };
    assert.equal(isMemberFormEmailSent(emailSentOnly), true);
    assert.equal(Boolean(emailSentOnly.formSignedAndArchived), false);

    const bothDone: Member = {
      ...baseMember,
      signedFormEmailSent: true,
      formSignedAndArchived: true,
    };
    assert.equal(isMemberFormEmailSent(bothDone), true);
    assert.equal(Boolean(bothDone.formSignedAndArchived), true);
  });

  it('sorts members by childFiscalCode and parentEmail', () => {
    const mA: Member = {
      ...baseMember,
      id: '1',
      childFiscalCode: 'AAABBB16E10B832X',
      parentEmail: 'zoe@example.com',
    };
    const mB: Member = {
      ...baseMember,
      id: '2',
      childFiscalCode: 'ZZZYYY16E10B832X',
      parentEmail: 'anna@example.com',
    };

    const byCfAsc = sortMembersList([mB, mA], 'childFiscalCode', 'asc');
    assert.deepEqual(
      byCfAsc.map((m) => m.id),
      ['1', '2']
    );

    const byEmailAsc = sortMembersList([mA, mB], 'parentEmail', 'asc');
    assert.deepEqual(
      byEmailAsc.map((m) => m.id),
      ['2', '1']
    );
  });
});

describe('Event Economics: Sustained Costs, Reserve Fund (display-only), and Individual Staff Compensation', () => {
  const sampleEvent: EventItem = {
    id: 'ev-1',
    name: 'Escursione Apuane',
    date: '2026-05-15',
    category: 'giornata',
    location: 'Alpi Apuane',
    memberPrice: 100,
    nonMemberPrice: 115,
    status: 'aperto',
  };

  const sampleBookings: EventBooking[] = [
    {
      id: 'b-1',
      eventId: 'ev-1',
      eventName: 'Escursione Apuane',
      memberId: 'm1',
      childName: 'Lorenzo Rossi',
      parentName: 'Marco Rossi',
      confirmed: true,
      depositAmount: 30,
      balanceAmount: 70,
      isDepositPaid: true,
      isBalancePaid: true,
      totalPrice: 100,
      annualCardValid: true,
      extraInsurancePaid: false,
      paymentMethod: 'Contanti',
    },
    {
      id: 'b-2',
      eventId: 'ev-1',
      eventName: 'Escursione Apuane',
      memberId: 'm2',
      childName: 'Sofia Verdi',
      parentName: 'Paolo Verdi',
      confirmed: true,
      depositAmount: 30,
      balanceAmount: 70,
      isDepositPaid: true,
      isBalancePaid: true,
      totalPrice: 100,
      annualCardValid: true,
      extraInsurancePaid: false,
      paymentMethod: 'Bonifico',
    },
  ];

  const workerA: StaffMember = {
    id: 'staff-a',
    name: 'Giulia Bianchi',
    role: 'Educatrice',
    fiscalCode: 'BNCGLI90A41B832K',
    email: 'giulia@example.com',
    phone: '3330001111',
  };

  const workerB: StaffMember = {
    id: 'staff-b',
    name: 'Luca Verdi',
    role: 'Guida Ambientale',
    fiscalCode: 'VRDLCU88B12B832M',
    email: 'luca@example.com',
    phone: '3330002222',
  };

  it('tracks sustained event costs, display-only association reserve fund, and individual staff payouts', () => {
    const transactions: CashTransaction[] = [
      // Cost sustained for the event (e.g., bus / merenda) linked via relatedEventId
      {
        id: 'tx-cost-1',
        date: '2026-05-15',
        description: 'Noleggio pulmino Escursione Apuane',
        category: 'Evento',
        method: 'Bonifico',
        income: 0,
        expense: 40,
        relatedEventId: 'ev-1',
      },
      // Individual staff payout for worker A (different from worker B)
      {
        id: 'tx-staff-a',
        date: '2026-05-15',
        description: 'Compenso Evento "Escursione Apuane" - Giulia Bianchi',
        category: 'Staff',
        method: 'Bonifico',
        income: 0,
        expense: 60,
        staffId: 'staff-a',
        staffPaymentKind: 'compenso_sportivo',
        relatedEventId: 'ev-1',
      },
      // Individual staff payout for worker B
      {
        id: 'tx-staff-b',
        date: '2026-05-15',
        description: 'Compenso Evento "Escursione Apuane" - Luca Verdi',
        category: 'Staff',
        method: 'Contanti',
        income: 0,
        expense: 35,
        staffId: 'staff-b',
        staffPaymentKind: 'compenso_sportivo',
        relatedEventId: 'ev-1',
      },
    ];

    // Custom reserve fund set on the event (display-only, does not create a CashTransaction)
    const eventWithCustomReserve: EventItem = {
      ...sampleEvent,
      customReserveFund: 30,
    };

    const fin = calculateEventFinancials(
      eventWithCustomReserve,
      sampleBookings,
      transactions
    );

    // Total collected from bookings = 200
    assert.equal(fin.totalCollected, 200);
    // Sustained costs (excluding staff payouts) = 40
    assert.equal(fin.totalSustainedCosts, 40);
    assert.equal(fin.eventExpenseTransactions.length, 1);
    // Display-only reserve fund = 30 (and transaction count remained 3, no extra transaction added)
    assert.equal(fin.reserveFund, 30);
    assert.equal(transactions.length, 3);
    // Available for staff compensation = 200 - 40 - 30 = 130
    assert.equal(fin.netToDivide, 130);
    // Total paid to staff = 60 + 35 = 95
    assert.equal(fin.totalStaffPaid, 95);
    assert.equal(fin.eventStaffTransactions.length, 2);
    // Remaining budget for staff = 130 - 95 = 35
    assert.equal(fin.remainingStaffBudget, 35);
    // Actual net remaining in association reserve fund = 200 - 40 - 95 = 65
    assert.equal(fin.actualAssociationRemainder, 65);

    // Verify that each individual worker's annual staff summary reflects their exact compensation
    const summaryA = calculateStaffAnnualSummary(workerA, transactions, 2026);
    const summaryB = calculateStaffAnnualSummary(workerB, transactions, 2026);

    assert.equal(summaryA.totalAsdPaid, 60);
    assert.equal(summaryA.asdCompensation, 60);
    assert.equal(summaryB.totalAsdPaid, 35);
    assert.equal(summaryB.asdCompensation, 35);
  });
});
