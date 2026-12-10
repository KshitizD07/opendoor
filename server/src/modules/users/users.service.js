import { usersRepository } from './users.repository.js';
import { sanitizeUser } from '../auth/auth.service.js';
import { AppError } from '../../utils/AppError.js';

class UsersService {
  /**
   * Fetch current user's profile
   * @param {string} userId
   * @returns {Promise<Object>} Sanitized user profile
   */
  async getProfile(userId) {
    const user = await usersRepository.findById(userId);
    if (!user) {
      throw new AppError('User profile not found', 404);
    }
    return sanitizeUser(user);
  }

  /**
   * Update current user's editable profile details.
   * Restricts updates to safe fields: fullName, phone, gender.
   *
   * @param {string} userId
   * @param {Object} updateData
   * @returns {Promise<Object>} Sanitized updated user profile
   */
  async updateProfile(userId, updateData) {
    const allowedUpdates = {};
    if (updateData.fullName !== undefined) allowedUpdates.fullName = updateData.fullName;
    if (updateData.phone !== undefined) allowedUpdates.phone = updateData.phone;
    if (updateData.gender !== undefined) allowedUpdates.gender = updateData.gender;

    const updatedUser = await usersRepository.updateUser(userId, allowedUpdates);
    if (!updatedUser) {
      throw new AppError('User profile not found', 404);
    }

    return sanitizeUser(updatedUser);
  }
}

export const usersService = new UsersService();
export { UsersService };
