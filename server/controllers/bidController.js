import Bid from '../models/Bid.js';
import Request from '../models/Request.js';
import { MCDM_PRESETS, rankSellersWithMCDM } from '../utils/sellerRankingModel.js';

// Compute QARM quality match score from mandatory and preferred specs
const computeQualityScore = (request, specsCompliance, preferredOffered) => {
  const totalMandatory = request.mandatorySpecs?.length || 0;
  const totalPreferred = request.preferredSpecs?.length || 0;

  const validSpecsCompliance = Array.isArray(specsCompliance) ? specsCompliance : [];
  const validPreferredOffered = Array.isArray(preferredOffered) ? preferredOffered : [];

  const satisfiedMandatoryCount = validSpecsCompliance.filter((c) => c.satisfied).length;
  const includedPreferredCount = validPreferredOffered.filter((p) => p.included).length;

  let qualityScore = 100;
  if (totalMandatory > 0 && totalPreferred > 0) {
    const mandScore = (satisfiedMandatoryCount / totalMandatory) * 70;
    const prefScore = (includedPreferredCount / totalPreferred) * 30;
    qualityScore = Math.round(mandScore + prefScore);
  } else if (totalMandatory > 0) {
    qualityScore = Math.round((satisfiedMandatoryCount / totalMandatory) * 100);
  } else if (totalPreferred > 0) {
    qualityScore = Math.round((includedPreferredCount / totalPreferred) * 100);
  }

  return { validSpecsCompliance, validPreferredOffered, qualityScore };
};

// @desc    Place a bid on a request (or re-place a previously withdrawn bid)
// @route   POST /api/bids
// @access  Private (Seller)
export const placeBid = async (req, res) => {
  try {
    const {
      requestId,
      bidAmount,
      deliveryTime,
      proposalMessage,
      specsCompliance,
      preferredOffered,
      warrantyMonths,
      productCondition,
    } = req.body;

    // Check if request exists
    const request = await Request.findById(requestId);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    if (request.status !== 'Active') {
      return res.status(400).json({ success: false, message: 'Bidding is closed for this request' });
    }

    // Check if seller is the buyer of the request
    if (request.buyer.toString() === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot place a bid on your own request' });
    }

    const { validSpecsCompliance, validPreferredOffered, qualityScore } = computeQualityScore(
      request,
      specsCompliance,
      preferredOffered
    );

    // Check if seller already bid on this request
    const existingBid = await Bid.findOne({ request: requestId, seller: req.user.id });
    if (existingBid) {
      if (existingBid.status !== 'Withdrawn') {
        return res.status(400).json({ success: false, message: 'You have already placed a bid on this request' });
      }

      // Re-activate withdrawn bid with updated terms
      existingBid.bidAmount = bidAmount;
      existingBid.deliveryTime = deliveryTime;
      existingBid.proposalMessage = proposalMessage;
      existingBid.specsCompliance = validSpecsCompliance;
      existingBid.preferredOffered = validPreferredOffered;
      existingBid.qualityScore = qualityScore;
      if (warrantyMonths !== undefined) existingBid.warrantyMonths = Math.max(0, Number(warrantyMonths) || 0);
      if (productCondition !== undefined) existingBid.productCondition = productCondition;
      existingBid.status = 'Pending';
      await existingBid.save();

      return res.status(200).json({
        success: true,
        data: existingBid,
      });
    }

    const bid = await Bid.create({
      request: requestId,
      seller: req.user.id,
      bidAmount,
      deliveryTime,
      proposalMessage,
      specsCompliance: validSpecsCompliance,
      preferredOffered: validPreferredOffered,
      qualityScore,
      warrantyMonths: Math.max(0, Number(warrantyMonths) || 0),
      productCondition: productCondition || 'Brand New / OEM',
    });

    res.status(201).json({
      success: true,
      data: bid,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all bids for a request (Buyer compares bids, Seller checks their own)
// @route   GET /api/bids/request/:requestId
// @access  Private
export const getBidsForRequest = async (req, res) => {
  try {
    const request = await Request.findById(req.params.requestId);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    let bids;
    // If user is the buyer who posted the request, they can see all active (non-withdrawn) bids from other sellers
    if (request.buyer.toString() === req.user.id) {
      bids = await Bid.find({
        request: req.params.requestId,
        seller: { $ne: req.user.id },
        status: { $ne: 'Withdrawn' },
      })
        .populate('seller', 'name email rating businessName phone tier')
        .sort({ bidAmount: 1 }); // Sort by lowest bid amount first
    } else {
      // Sellers can only see their own bid for this request
      bids = await Bid.find({ request: req.params.requestId, seller: req.user.id })
        .populate('seller', 'name email rating businessName phone tier');
    }

    res.status(200).json({
      success: true,
      data: bids,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get logged in seller's bids
// @route   GET /api/bids/my
// @access  Private (Seller)
export const getMyBids = async (req, res) => {
  try {
    const bids = await Bid.find({ seller: req.user.id })
      .populate({
        path: 'request',
        populate: {
          path: 'buyer',
          select: 'name email rating'
        }
      })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: bids,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all bids received by buyer across all their requests
// @route   GET /api/bids/received
// @access  Private (Buyer)
export const getReceivedBids = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;

    // 1. Find all requests posted by this buyer
    const myRequests = await Request.find({ buyer: userId }, '_id');
    const myRequestIds = myRequests.map(r => r._id);

    if (myRequestIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        data: [],
      });
    }

    // 2. Find all non-withdrawn bids submitted for these requests by other sellers (strictly excluding self)
    const bids = await Bid.find({
      request: { $in: myRequestIds },
      seller: { $ne: userId },
      status: { $ne: 'Withdrawn' },
    })
      .populate('seller', 'name email rating businessName phone')
      .populate('request', 'title category budget deadline status mandatorySpecs preferredSpecs')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: bids.length,
      data: bids,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    ML-based MCDM Seller Comparison & Ranking for a buyer's request
// @route   GET/POST /api/bids/compare/:requestId
// @access  Private (Buyer owner)
export const compareSellersForRequest = async (req, res) => {
  try {
    const request = await Request.findById(req.params.requestId);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    if (request.buyer.toString() !== req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to compare seller bids for this request',
      });
    }

    const bids = await Bid.find({
      request: req.params.requestId,
      seller: { $ne: req.user.id },
      status: { $ne: 'Withdrawn' },
    }).populate('seller', 'name email rating businessName phone tier');

    const sellerIds = [...new Set(bids.map((b) => b.seller?._id).filter(Boolean))];
    const sellerStatsMap = new Map();

    if (sellerIds.length > 0) {
      const aggregated = await Bid.aggregate([
        {
          $match: {
            seller: { $in: sellerIds },
            status: { $ne: 'Withdrawn' },
          },
        },
        {
          $group: {
            _id: '$seller',
            totalBids: { $sum: 1 },
            acceptedOrders: {
              $sum: { $cond: [{ $eq: ['$status', 'Accepted'] }, 1, 0] },
            },
            completedOrders: {
              $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] },
            },
          },
        },
      ]);

      for (const row of aggregated) {
        sellerStatsMap.set(String(row._id), {
          totalBids: row.totalBids,
          acceptedOrders: row.acceptedOrders,
          completedOrders: row.completedOrders,
        });
      }
    }

    const mode = req.body?.mode || req.query?.mode || 'balanced';
    const customWeights = req.body?.weights || null;

    const rankingResult = rankSellersWithMCDM(request, bids, sellerStatsMap, {
      mode,
      customWeights,
    });

    res.status(200).json({
      success: true,
      data: {
        request,
        presets: MCDM_PRESETS,
        ...rankingResult,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update bid status (Buyer) or edit/withdraw/re-place bid (Seller)
// @route   PUT /api/bids/:id
// @access  Private
export const updateBidStatus = async (req, res) => {
  try {
    const {
      status,
      bidAmount,
      deliveryTime,
      proposalMessage,
      specsCompliance,
      preferredOffered,
      warrantyMonths,
      productCondition,
    } = req.body;
    const bid = await Bid.findById(req.params.id).populate('request');

    if (!bid) {
      return res.status(404).json({ success: false, message: 'Bid not found' });
    }

    const request = bid.request;
    const isBuyerAction = ['Shortlisted', 'Accepted', 'Completed'].includes(status);
    const hasSellerEdits =
      bidAmount !== undefined ||
      deliveryTime !== undefined ||
      proposalMessage !== undefined ||
      specsCompliance !== undefined ||
      preferredOffered !== undefined ||
      warrantyMonths !== undefined ||
      productCondition !== undefined;

    // Buyer actions: Shortlist, Accept, or Complete
    if (isBuyerAction) {
      if (request.buyer.toString() !== req.user.id) {
        return res.status(401).json({ success: false, message: 'Not authorized to update this bid status' });
      }

      if (bid.status === 'Withdrawn') {
        return res.status(400).json({ success: false, message: 'Cannot update a withdrawn bid' });
      }

      if (status === 'Shortlisted') {
        if (request.status !== 'Active') {
          return res.status(400).json({ success: false, message: 'Cannot shortlist bids once the request is no longer active' });
        }
        if (bid.status !== 'Pending') {
          return res.status(400).json({ success: false, message: `Only Pending bids can be shortlisted (current status: ${bid.status})` });
        }
      }

      if (status === 'Accepted') {
        if (bid.status === 'Accepted' || bid.status === 'Completed') {
          return res.status(400).json({ success: false, message: `Bid is already ${bid.status.toLowerCase()}` });
        }
        if (request.status !== 'Active') {
          return res.status(400).json({ success: false, message: 'A bid has already been accepted for this request' });
        }
        const alreadyAccepted = await Bid.findOne({
          request: request._id,
          _id: { $ne: bid._id },
          status: { $in: ['Accepted', 'Completed'] },
        });
        if (alreadyAccepted) {
          return res.status(400).json({ success: false, message: 'Another bid has already been accepted for this request' });
        }
      }

      if (status === 'Completed' && bid.status !== 'Accepted') {
        return res.status(400).json({
          success: false,
          message: `Only an Accepted bid can be marked Completed (current status: ${bid.status})`,
        });
      }

      bid.status = status;
      await bid.save();

      // If accepted, mark other active bids as Outbid (leaving Withdrawn intact), and mark Request as In Progress
      if (status === 'Accepted') {
        request.status = 'In Progress';
        await request.save();

        await Bid.updateMany(
          {
            request: request._id,
            _id: { $ne: bid._id },
            status: { $in: ['Pending', 'Shortlisted'] },
          },
          { status: 'Outbid' }
        );
      } else if (status === 'Completed') {
        request.status = 'Completed';
        await request.save();
      }
    }
    // Seller action: Withdraw
    else if (status === 'Withdrawn') {
      if (bid.seller.toString() !== req.user.id) {
        return res.status(401).json({ success: false, message: 'Not authorized to withdraw this bid' });
      }

      if (!['Pending', 'Shortlisted'].includes(bid.status)) {
        return res.status(400).json({ success: false, message: `Cannot withdraw a bid with status ${bid.status}` });
      }

      bid.status = 'Withdrawn';
      await bid.save();
    }
    // Seller action: Edit Pending bid or re-place a Withdrawn bid
    else if (hasSellerEdits || status === 'Pending') {
      if (bid.seller.toString() !== req.user.id) {
        return res.status(401).json({ success: false, message: 'Not authorized to edit this bid' });
      }

      if (!request || request.status !== 'Active') {
        return res.status(400).json({ success: false, message: 'Bidding is closed for this request' });
      }

      if (!['Pending', 'Withdrawn'].includes(bid.status)) {
        return res.status(400).json({
          success: false,
          message: `Only Pending or Withdrawn bids can be edited (current status: ${bid.status})`,
        });
      }

      if (bidAmount !== undefined) bid.bidAmount = bidAmount;
      if (deliveryTime !== undefined) bid.deliveryTime = deliveryTime;
      if (proposalMessage !== undefined) bid.proposalMessage = proposalMessage;
      if (warrantyMonths !== undefined) bid.warrantyMonths = Math.max(0, Number(warrantyMonths) || 0);
      if (productCondition !== undefined) bid.productCondition = productCondition;

      const nextSpecs = specsCompliance !== undefined ? specsCompliance : bid.specsCompliance;
      const nextPreferred = preferredOffered !== undefined ? preferredOffered : bid.preferredOffered;
      const { validSpecsCompliance, validPreferredOffered, qualityScore } = computeQualityScore(
        request,
        nextSpecs,
        nextPreferred
      );

      bid.specsCompliance = validSpecsCompliance;
      bid.preferredOffered = validPreferredOffered;
      bid.qualityScore = qualityScore;
      bid.status = 'Pending';

      await bid.save();
    } else {
      return res.status(400).json({ success: false, message: 'Invalid status update request' });
    }

    res.status(200).json({
      success: true,
      data: bid,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
