import { hostelsRepository } from './hostels.repository.js';
import AppError from '../../utils/AppError.js';

class HostelsService {
  async listHostels() {
    return hostelsRepository.listHostels();
  }

  async getBedsAvailability({ hostelId, floorId, floorNumber }) {
    let targetHostel = null;
    if (hostelId) {
      targetHostel = await hostelsRepository.findHostelByIdOrName(hostelId);
      if (!targetHostel) {
        throw new AppError('Hostel not found', 404);
      }
    } else {
      const all = await hostelsRepository.listHostels();
      if (all.length === 0) {
        return { hostel: null, floors: [], rooms: [] };
      }
      targetHostel = all[0];
    }

    const grid = await hostelsRepository.getBedsAvailability({
      hostelId: targetHostel.id,
      floorId,
      floorNumber,
    });

    return {
      hostel: targetHostel,
      floors: grid.floors,
      rooms: grid.rooms,
    };
  }
}

export const hostelsService = new HostelsService();
export { HostelsService };
