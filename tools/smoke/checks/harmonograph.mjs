// 8.1: idle between strokes on Low, and a new drawing on N.
import { record, evaluate, waitFor, bootStage, stageFps } from '../harness.mjs';

export default [['idles between strokes on Low, and N starts a new drawing', async () => {
    await bootStage('w=harmonograph&tier=low');
    const at = await evaluate('WP.stage.manager.drawn');
    const low = await stageFps();
    if (low > 8) record(`Low ran at ${low} fps; it should idle between strokes (about 4)`);
    if (await evaluate('WP.stage.manager.drawn') <= at) record('the pen did not move on Low');
    await bootStage('w=harmonograph&tier=high');
    if (await stageFps(1500) < 20) record('High didn\'t draw at the slow-motion rate');
    await evaluate('WP.stage.manager.newDrawing()');
    const fresh = await waitFor(() => evaluate("WP.stage.manager.phase === 'draw' && WP.stage.manager.pile.length === 1"), 8000);
    if (!fresh) record('N did not pile the sheet and start a new one');
    return true;
}]];
