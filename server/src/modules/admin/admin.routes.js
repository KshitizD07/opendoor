import { Router } from 'express';
import { adminController } from './admin.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { updateGatepassRuleSchema } from '../gatepass/gatepass.schema.js';
import {
  importUsersSchema,
  userIdParamsSchema,
  mergeUsersSchema,
  createBookingRoundSchema,
  createFeeStructureSchema,
  createWardenAssignmentSchema,
  createHostelSchema,
  createFloorSchema,
  createRoomSchema,
  createBedSchema,
  updateBedStatusSchema,
  createHolidaySchema,
} from './admin.schema.js';

export const adminRouter = Router();

adminRouter.use(authenticate, authorize('admin:*'));

// Users & Data Integrity
adminRouter.post('/users/import', validate(importUsersSchema), adminController.importUsers.bind(adminController));
adminRouter.get('/users/pending', adminController.listPendingUsers.bind(adminController));
adminRouter.post('/users/:id/approve', validate(userIdParamsSchema), adminController.approveUser.bind(adminController));
adminRouter.get('/duplicates', adminController.getDuplicates.bind(adminController));
adminRouter.post('/users/merge', validate(mergeUsersSchema), adminController.mergeUsers.bind(adminController));
adminRouter.delete('/users/:id', validate(userIdParamsSchema), adminController.deleteUser.bind(adminController));
adminRouter.post('/users/:id/delete', validate(userIdParamsSchema), adminController.deleteUser.bind(adminController));

// Rounds & Fee Structures
adminRouter.get('/booking-rounds', adminController.listBookingRounds.bind(adminController));
adminRouter.post('/booking-rounds', validate(createBookingRoundSchema), adminController.createBookingRound.bind(adminController));
adminRouter.get('/fee-structures', adminController.listFeeStructures.bind(adminController));
adminRouter.post('/fee-structures', validate(createFeeStructureSchema), adminController.createFeeStructure.bind(adminController));

// Warden Assignments
adminRouter.get('/warden-assignments', adminController.listWardenAssignments.bind(adminController));
adminRouter.post('/warden-assignments', validate(createWardenAssignmentSchema), adminController.createWardenAssignment.bind(adminController));

// Audit Logs & Audited CSV Exports
adminRouter.get('/audit-logs', adminController.getAuditLogs.bind(adminController));
adminRouter.get('/export/scans', adminController.exportScans.bind(adminController));
adminRouter.get('/export/payments', adminController.exportPayments.bind(adminController));

// Hostel Inventory CRUD
adminRouter.get('/hostels', adminController.listHostels.bind(adminController));
adminRouter.post('/hostels', validate(createHostelSchema), adminController.createHostel.bind(adminController));
adminRouter.put('/hostels/:id', validate(userIdParamsSchema), adminController.updateHostel.bind(adminController));
adminRouter.delete('/hostels/:id', validate(userIdParamsSchema), adminController.deleteHostel.bind(adminController));

adminRouter.post('/floors', validate(createFloorSchema), adminController.createFloor.bind(adminController));
adminRouter.delete('/floors/:id', validate(userIdParamsSchema), adminController.deleteFloor.bind(adminController));

adminRouter.post('/rooms', validate(createRoomSchema), adminController.createRoom.bind(adminController));
adminRouter.delete('/rooms/:id', validate(userIdParamsSchema), adminController.deleteRoom.bind(adminController));

adminRouter.post('/beds', validate(createBedSchema), adminController.createBed.bind(adminController));
adminRouter.patch('/beds/:id', validate(updateBedStatusSchema), adminController.updateBedStatus.bind(adminController));
adminRouter.delete('/beds/:id', validate(userIdParamsSchema), adminController.deleteBed.bind(adminController));

// GatePass Rules & Holidays
adminRouter.post('/gatepass-rules', validate(updateGatepassRuleSchema), adminController.upsertGatepassRule.bind(adminController));
adminRouter.get('/holidays', adminController.listHolidays.bind(adminController));
adminRouter.post('/holidays', validate(createHolidaySchema), adminController.createHoliday.bind(adminController));
adminRouter.delete('/holidays/:id', validate(userIdParamsSchema), adminController.deleteHoliday.bind(adminController));

export default adminRouter;
