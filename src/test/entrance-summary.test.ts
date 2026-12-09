import { test, expect } from "vitest";
import { buildEntranceDaily, getEntranceGrandTotal } from "@/modules/ReportsModule";

test("November 11 validation example: 2000 booking deposit + 1100 entrance grand total = 3100", () => {
  const booking: any = {
    id: 101,
    transaction_no: "BK-101",
    module: "Booking",
    booking_type: "Exclusive",
    status: "ONGOING",
    date_time: "2026-11-11T09:00:00Z",
    amount_paid: 13000,
    deposit_amount: 2000,
    deposit_date: "2026-11-11",
    balance: 11000,
  };

  const walkInEntrance: any = {
    id: 102,
    transaction_no: "ENT-102",
    module: "Entrance",
    date_time: "2026-11-11T14:30:00Z",
    entrance_amount: 1000,
    maintenance_fee: 100,
    grand_total: 1100,
    amount_paid: 1000,
  };

  const result = buildEntranceDaily([booking, walkInEntrance], "2026-11");
  expect(result).toEqual([{ date: "2026-11-11", total: 3100 }]);
});

test("Ensures booking maintenance fee is not added to entrance sales and Maint Fee is not duplicated", () => {
  const booking: any = {
    id: 201,
    transaction_no: "BK-201",
    module: "Booking",
    booking_type: "Non-Exclusive",
    date_time: "2026-11-11T10:00:00Z",
    amount_paid: 8000,
    deposit_amount: 2000,
    deposit_date: "2026-11-11",
    maintenance_fee: 500, // Should NOT be added to entrance sales
  };

  const entrance: any = {
    id: 202,
    transaction_no: "ENT-202",
    module: "Entrance",
    date_time: "2026-11-11T11:00:00Z",
    amount_paid: 1000,
    maintenance_fee: 100,
  };

  const result = buildEntranceDaily([booking, entrance], "2026-11");
  // 2000 deposit + 1100 entrance = 3100
  expect(result).toEqual([{ date: "2026-11-11", total: 3100 }]);
});

test("Excludes unrelated modules (Room, Tent, Games, Table Rent, Food)", () => {
  const room: any = { id: 301, module: "Room", date_time: "2026-11-11T10:00:00Z", amount_paid: 1500 };
  const tent: any = { id: 302, module: "Tent", date_time: "2026-11-11T10:00:00Z", amount_paid: 500 };
  const tableRent: any = { id: 303, module: "Table Rent", date_time: "2026-11-11T10:00:00Z", amount_paid: 300 };
  const games: any = { id: 304, module: "Games Rental", date_time: "2026-11-11T10:00:00Z", amount_paid: 200 };

  const entrance: any = {
    id: 305,
    module: "Entrance",
    date_time: "2026-11-11T12:00:00Z",
    amount_paid: 1000,
    maintenance_fee: 100,
  };

  const result = buildEntranceDaily([room, tent, tableRent, games, entrance], "2026-11");
  expect(result).toEqual([{ date: "2026-11-11", total: 1100 }]);
});

test("Logged booking payment replaces deposit fallback without duplicate counting", () => {
  const booking: any = {
    id: 401,
    transaction_no: "BK-401",
    module: "Booking",
    booking_type: "Exclusive",
    amount_paid: 10000,
    deposit_amount: 2000,
    deposit_date: "2026-11-11",
  };

  const paymentLog = [
    { id: 99, transaction_id: 401, payment_date: "2026-11-11", amount: 2000 },
  ];

  const result = buildEntranceDaily(
    [booking],
    "2026-11",
    paymentLog as any,
    new Map([[401, booking]])
  );

  expect(result).toEqual([{ date: "2026-11-11", total: 2000 }]);
});

test("Excludes orphaned booking payments without a valid parent booking", () => {
  const orphanPayment = [
    { id: 501, transaction_id: 9999, payment_date: "2026-11-26", amount: 5500 },
  ];

  const result = buildEntranceDaily([], "2026-11", orphanPayment as any, new Map());
  expect(result).toEqual([]);
});

test("Excludes bookings with null deposit_date when no booking_payments record exists", () => {
  const bookingNoDepositDate: any = {
    id: 622,
    transaction_no: "BK-622",
    module: "Booking",
    booking_type: "Exclusive",
    date_time: "2026-11-26T09:00:00Z",
    amount_paid: 7500,
    deposit_amount: 7500,
    deposit_date: null,
    date_settled: "2026-11-26",
  };

  const result = buildEntranceDaily([bookingNoDepositDate], "2026-11", [], new Map([[622, bookingNoDepositDate]]));
  expect(result).toEqual([]);
});

test("Includes verified settlement payments on payment_date and deduplicates payment IDs", () => {
  const booking622: any = {
    id: 622,
    transaction_no: "BK-622",
    module: "Booking",
    booking_type: "Exclusive",
    status: "ONGOING",
    date_time: "2026-11-10T09:00:00Z",
    amount_paid: 7500,
    deposit_amount: 7500,
    deposit_date: null,
    date_settled: "2026-11-26",
  };

  const booking616: any = {
    id: 616,
    transaction_no: "BK-616",
    module: "Booking",
    booking_type: "Non-Exclusive",
    status: "ONGOING",
    date_time: "2026-11-12T09:00:00Z",
    amount_paid: 13000,
    deposit_amount: 13000,
    deposit_date: null,
    date_settled: "2026-11-29",
  };

  const cancelledBooking: any = {
    id: 699,
    transaction_no: "BK-699",
    module: "Booking",
    status: "Cancelled",
    date_time: "2026-11-26T09:00:00Z",
  };

  const payments = [
    { id: 1001, transaction_id: 622, payment_date: "2026-11-26", amount: 5500 },
    { id: 1001, transaction_id: 622, payment_date: "2026-11-26", amount: 5500 },
    { id: 1002, transaction_id: 616, payment_date: "2026-11-29", amount: 11500 },
    { id: 1003, transaction_id: 699, payment_date: "2026-11-26", amount: 3000 },
  ];

  const byId = new Map<number, any>([
    [622, booking622],
    [616, booking616],
    [699, cancelledBooking],
  ]);

  const result = buildEntranceDaily([booking622, booking616, cancelledBooking], "2026-11", payments as any, byId);
  expect(result).toEqual([
    { date: "2026-11-26", total: 5500 },
    { date: "2026-11-29", total: 11500 },
  ]);
});
