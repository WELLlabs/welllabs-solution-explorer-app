// Role-based tours (frontend/src/tours)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getTourForRole, hasCompletedTour } from '../../frontend/src/tours/index.js';
import funderTour from '../../frontend/src/tours/funderTour.js';
import consultantTour from '../../frontend/src/tours/consultantTour.js';

describe('Which tour each role gets', () => {
  it('Funder gets the funder tour', () => {
    assert.equal(getTourForRole('Funder').id, funderTour.id);
  });

  it('old Donor accounts also get the funder tour', () => {
    assert.equal(getTourForRole('Donor').id, funderTour.id);
  });

  it('Consultant gets the consultant tour', () => {
    assert.equal(getTourForRole('Consultant').id, consultantTour.id);
  });

  it('roles without their own tour get the default (funder) tour', () => {
    assert.equal(getTourForRole('Citizen').id, funderTour.id);
    assert.equal(getTourForRole(undefined).id, funderTour.id);
  });
});

describe('Tour content', () => {
  for (const tour of [funderTour, consultantTour]) {
    it(`${tour.id} has 7 steps, each with an id, a title, text and something to highlight`, () => {
      assert.equal(tour.steps.length, 7);
      for (const step of tour.steps) {
        assert.ok(step.id, 'id');
        assert.ok(step.title, `title for ${step.id}`);
        assert.ok(step.body, `text (body) for ${step.id}`);
        assert.ok(Array.isArray(step.targets) && step.targets.length > 0, `targets for ${step.id}`);
      }
    });
  }

  it('tour ids are different', () => {
    assert.notEqual(funderTour.id, consultantTour.id);
  });
});

describe('Has the user finished the tour?', () => {
  it('no user: not finished', () => {
    assert.equal(hasCompletedTour(null, funderTour), false);
  });

  it('new user: not finished', () => {
    assert.equal(hasCompletedTour({ seenTours: [] }, consultantTour), false);
  });

  it('finished when the tour id is in seenTours', () => {
    assert.equal(hasCompletedTour({ seenTours: [consultantTour.id] }, consultantTour), true);
  });

  it('finishing one tour does not count for the other', () => {
    assert.equal(hasCompletedTour({ seenTours: [funderTour.id] }, consultantTour), false);
  });

  it('the old hasSeenTour flag only counts for the funder tour', () => {
    assert.equal(hasCompletedTour({ hasSeenTour: true }, funderTour), true);
    assert.equal(hasCompletedTour({ hasSeenTour: true }, consultantTour), false);
  });
});
