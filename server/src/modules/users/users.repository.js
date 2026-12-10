import { authRepository } from '../auth/auth.repository.js';

/**
 * Users Data Access Layer Repository.
 * Re-uses the centralized authRepository user store to maintain consistency across modules.
 */
class UsersRepository {
  /**
   * Find user by unique ID
   * @param {string} id
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    return authRepository.findById(id);
  }

  /**
   * Update user details
   * @param {string} id
   * @param {Object} updates
   * @returns {Promise<Object|null>}
   */
  async updateUser(id, updates) {
    return authRepository.updateUser(id, updates);
  }
}

export const usersRepository = new UsersRepository();
export { UsersRepository };
