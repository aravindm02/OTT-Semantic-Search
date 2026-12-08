import { Router } from 'express';
import {
	archiveContent,
	createContent,
	deleteContent,
	publishContent,
	requestResync,
	unpublishContent,
	updateContent
} from './cms.service.js';

const router = Router();

const handle = fn => async (req, res) => {
	try {
		res.status(200).json({ status: 'success', response: await fn(req) });
	} catch (err) {
		res.status(err.status || 500).json({ status: 'error', message: err.message });
	}
};

router.post('/content', handle(req => createContent(req.body)));
router.put('/content/:id', handle(req => updateContent(req.params.id, req.body)));
router.post('/content/:id/publish', handle(req => publishContent(req.params.id)));
router.post('/content/:id/unpublish', handle(req => unpublishContent(req.params.id)));
router.post('/content/:id/archive', handle(req => archiveContent(req.params.id)));
router.delete('/content/:id', handle(req => deleteContent(req.params.id)));
router.post('/resync', handle(() => requestResync()));

export default router;
