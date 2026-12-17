import express from 'express';
import {
  placeBid,
  getBidsForRequest,
  getMyBids,
  getReceivedBids,
  compareSellersForRequest,
  updateBidStatus
} from '../controllers/bidController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect); // All bid routes require authentication

router.post('/', placeBid);
router.get('/received', getReceivedBids);
router.get('/compare/:requestId', compareSellersForRequest);
router.post('/compare/:requestId', compareSellersForRequest);
router.get('/request/:requestId', getBidsForRequest);
router.get('/my', getMyBids);
router.put('/:id', updateBidStatus);

export default router;
