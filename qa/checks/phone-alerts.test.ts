import {describe,it,expect} from 'bun:test';
import {valueAlertsAllowed} from '../../src/lib/phone/eligibility';
describe('optional value phone and Telegram alerts',()=>{
 it('never alerts value bets without explicit opt-in',()=>{expect(valueAlertsAllowed(10,false,3)).toBe(false);});
 it('requires the selected minimum edge',()=>{expect(valueAlertsAllowed(2.99,true,3)).toBe(false);expect(valueAlertsAllowed(3,true,3)).toBe(true);});
 it('rejects invalid thresholds and non-finite edges',()=>{expect(valueAlertsAllowed(4,true,1)).toBe(false);expect(valueAlertsAllowed(4,true,21)).toBe(false);expect(valueAlertsAllowed(NaN,true,3)).toBe(false);});
});
