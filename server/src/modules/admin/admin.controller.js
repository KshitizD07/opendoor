import { adminService } from './admin.service.js';
import { adminRepository } from './admin.repository.js';
import { hostelsRepository } from '../hostels/hostels.repository.js';
import { gatepassService } from '../gatepass/gatepass.service.js';
import { recordAuditLog } from '../../middleware/audit.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';
import AppError from '../../utils/AppError.js';

class AdminController {
  async importUsers(req, res, next) {
    try {
      const data = await adminService.importUsers({ ...req.body, admin: req.user, req });
      return sendCreated(res, data, 'User roster import processed');
    } catch (error) {
      next(error);
    }
  }

  async listPendingUsers(req, res, next) {
    try {
      const data = await adminService.listPendingUsers();
      return sendSuccess(res, data, 'Pending users retrieved');
    } catch (error) {
      next(error);
    }
  }

  async approveUser(req, res, next) {
    try {
      const data = await adminService.approveUser({
        userId: req.params.id,
        admin: req.user,
        req,
      });
      return sendSuccess(res, data, 'User approved');
    } catch (error) {
      next(error);
    }
  }

  async getDuplicates(req, res, next) {
    try {
      const data = await adminService.getDuplicates();
      return sendSuccess(res, data, 'Duplicate check complete');
    } catch (error) {
      next(error);
    }
  }

  async mergeUsers(req, res, next) {
    try {
      const data = await adminService.mergeUsers({ ...req.body, admin: req.user, req });
      return sendSuccess(res, data, 'Users merged and logs consolidated');
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(req, res, next) {
    try {
      const data = await adminService.deleteUser({
        userId: req.params.id,
        admin: req.user,
        req,
      });
      return sendSuccess(res, data, 'User marked departed and queued for purge');
    } catch (error) {
      next(error);
    }
  }

  async listBookingRounds(req, res, next) {
    try {
      return sendSuccess(res, await adminService.listBookingRounds(), 'Booking rounds retrieved');
    } catch (error) {
      next(error);
    }
  }

  async createBookingRound(req, res, next) {
    try {
      const data = await adminService.createBookingRound({
        payload: req.body,
        admin: req.user,
        req,
      });
      return sendCreated(res, data, 'Booking round created');
    } catch (error) {
      next(error);
    }
  }

  async listFeeStructures(req, res, next) {
    try {
      return sendSuccess(res, await adminService.listFeeStructures(), 'Fee structures retrieved');
    } catch (error) {
      next(error);
    }
  }

  async createFeeStructure(req, res, next) {
    try {
      const data = await adminService.createFeeStructure({
        payload: req.body,
        admin: req.user,
        req,
      });
      return sendCreated(res, data, 'Fee structure saved');
    } catch (error) {
      next(error);
    }
  }

  async listWardenAssignments(req, res, next) {
    try {
      return sendSuccess(res, await adminService.listWardenAssignments(), 'Warden assignments retrieved');
    } catch (error) {
      next(error);
    }
  }

  async createWardenAssignment(req, res, next) {
    try {
      const data = await adminService.createWardenAssignment({
        payload: req.body,
        admin: req.user,
        req,
      });
      return sendCreated(res, data, 'Warden assignment created');
    } catch (error) {
      next(error);
    }
  }

  async getAuditLogs(req, res, next) {
    try {
      const isManualAction =
        req.query.isManualAction === 'true'
          ? true
          : req.query.isManualAction === 'false'
            ? false
            : undefined;
      const data = await adminService.getAuditLogs({
        entityType: req.query.entityType,
        entityId: req.query.entityId,
        isManualAction,
        limit: req.query.limit ? Number(req.query.limit) : 100,
      });
      return sendSuccess(res, data, 'Audit logs retrieved');
    } catch (error) {
      next(error);
    }
  }

  async exportScans(req, res, next) {
    try {
      const csv = await adminService.exportScansCsv({
        filters: req.query,
        admin: req.user,
        req,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="scans-export.csv"');
      return res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  }

  async exportPayments(req, res, next) {
    try {
      const csv = await adminService.exportPaymentsCsv({
        filters: req.query,
        admin: req.user,
        req,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="payments-export.csv"');
      return res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  }

  // Inventory & Holidays CRUD
  async listHostels(req, res, next) {
    try {
      return sendSuccess(res, { hostels: await hostelsRepository.listHostels() }, 'Hostels retrieved');
    } catch (error) {
      next(error);
    }
  }

  async createHostel(req, res, next) {
    try {
      const hostel = await adminRepository.createHostel(req.body);
      await recordAuditLog({ actor: req.user, action: 'hostel.create', entityType: 'hostel', entityId: hostel.id, afterJson: hostel, req });
      return sendCreated(res, { hostel }, 'Hostel created');
    } catch (error) {
      next(error);
    }
  }

  async updateHostel(req, res, next) {
    try {
      const hostel = await adminRepository.updateHostel(req.params.id, req.body);
      if (!hostel) throw new AppError('Hostel not found', 404);
      return sendSuccess(res, { hostel }, 'Hostel updated');
    } catch (error) {
      next(error);
    }
  }

  async deleteHostel(req, res, next) {
    try {
      const deleted = await adminRepository.deleteHostel(req.params.id);
      if (!deleted) throw new AppError('Hostel not found', 404);
      return sendSuccess(res, { deleted: true }, 'Hostel deleted');
    } catch (error) {
      next(error);
    }
  }

  async createFloor(req, res, next) {
    try {
      const floor = await adminRepository.createFloor(req.body);
      return sendCreated(res, { floor }, 'Floor created');
    } catch (error) {
      next(error);
    }
  }

  async deleteFloor(req, res, next) {
    try {
      const deleted = await adminRepository.deleteFloor(req.params.id);
      if (!deleted) throw new AppError('Floor not found', 404);
      return sendSuccess(res, { deleted: true }, 'Floor deleted');
    } catch (error) {
      next(error);
    }
  }

  async createRoom(req, res, next) {
    try {
      const room = await adminRepository.createRoom(req.body);
      return sendCreated(res, { room }, 'Room created');
    } catch (error) {
      next(error);
    }
  }

  async deleteRoom(req, res, next) {
    try {
      const deleted = await adminRepository.deleteRoom(req.params.id);
      if (!deleted) throw new AppError('Room not found', 404);
      return sendSuccess(res, { deleted: true }, 'Room deleted');
    } catch (error) {
      next(error);
    }
  }

  async createBed(req, res, next) {
    try {
      const bed = await adminRepository.createBed(req.body);
      return sendCreated(res, { bed }, 'Bed created');
    } catch (error) {
      next(error);
    }
  }

  async updateBedStatus(req, res, next) {
    try {
      const bed = await adminRepository.updateBedStatus(req.params.id, req.body.status);
      if (!bed) throw new AppError('Bed not found', 404);
      return sendSuccess(res, { bed }, 'Bed status updated');
    } catch (error) {
      next(error);
    }
  }

  async deleteBed(req, res, next) {
    try {
      const deleted = await adminRepository.deleteBed(req.params.id);
      if (!deleted) throw new AppError('Bed not found', 404);
      return sendSuccess(res, { deleted: true }, 'Bed deleted');
    } catch (error) {
      next(error);
    }
  }

  async listHolidays(req, res, next) {
    try {
      return sendSuccess(res, { holidays: await adminRepository.listHolidays() }, 'Holidays retrieved');
    } catch (error) {
      next(error);
    }
  }

  async createHoliday(req, res, next) {
    try {
      const holiday = await adminRepository.createHoliday({
        ...req.body,
        createdBy: req.user.id,
      });
      return sendCreated(res, { holiday }, 'Holiday created');
    } catch (error) {
      next(error);
    }
  }

  async deleteHoliday(req, res, next) {
    try {
      const deleted = await adminRepository.deleteHoliday(req.params.id);
      if (!deleted) throw new AppError('Holiday not found', 404);
      return sendSuccess(res, { deleted: true }, 'Holiday deleted');
    } catch (error) {
      next(error);
    }
  }

  async upsertGatepassRule(req, res, next) {
    try {
      const data = await gatepassService.updateRule({
        ...req.body,
        admin: req.user,
        req,
      });
      return sendCreated(res, data, 'GatePass rule saved');
    } catch (error) {
      next(error);
    }
  }
}

export const adminController = new AdminController();
export { AdminController };
