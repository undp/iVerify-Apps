import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphqlError } from './graphql/transport';
import {
  makeStory,
  resetFakeApi,
  state,
  type FakeStory,
} from './test/fake-api';
import { openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

const ID = 'STORY-2026-009';
const called = (name: string) =>
  state.calls.filter((call) => call.name === name);

const given = (over: Partial<FakeStory> = {}) => {
  const story = makeStory(9, {
    title: 'Water safety',
    claim: 'The claim as it circulated',
    ratingJustification: '<p>Because the weather office said so.</p>',
    evidenceAndReferences: '<p><strong>[1]</strong> Weather report</p>',
    ...over,
  });
  state.stories.push(story);
  return story;
};

const published = {
  action: 'PUBLISH',
  state: 'DONE',
  attempts: 1,
  lastError: null,
  nextAttemptAt: null,
  publishedAt: '2026-10-02T16:20:00.000Z',
  requestedAt: '2026-10-02T16:19:00.000Z',
  requestedByName: 'Amina Diallo',
  upToDate: true,
  url: 'https://site.example.org/fact-checks/water',
  remark: null,
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('opening a story', () => {
  it.each([
    ['IN_PROGRESS', 'research'],
    ['PENDING', 'research'],
    ['READY_FOR_REVIEW', 'review'],
    ['FINAL_APPROVAL', 'approval'],
  ])('a story that is %s opens at %s', async (status, step) => {
    given({ status });
    const router = open(`/stories/${ID}`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/${step}`),
    );
  });

  it('a published story opens at the step 4 that follows publishing', async () => {
    given({ status: 'PUBLISHED', publication: published });
    const router = open(`/stories/${ID}`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/approval`),
    );
  });

  it('says when there is no such story', async () => {
    open('/stories/STORY-2099-999/research');
    expect(await screen.findByText('Story not found')).toBeInTheDocument();
  });

  it('shows the title, status, category and who has it', async () => {
    given({ categoryId: 'c2' });
    open(`/stories/${ID}/research`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Water safety' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('In progress').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Economy'))[0]).toBeInTheDocument();
    expect(screen.getByText(/Assignee : Kwame Mensah/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1. Research' })).toHaveAttribute(
      'aria-current',
      'step',
    );
  });
});

describe('Research', () => {
  it('shows the methodology, the research notes and the request as it came in', async () => {
    given({
      methodology: '<p>Reverse image search on three key frames</p>',
      researchNotes: '<p>The same clip was uploaded in 2019</p>',
    });
    open(`/stories/${ID}/research`);
    expect(
      await screen.findByRole('textbox', { name: 'Methodology' }),
    ).toHaveTextContent('Reverse image search on three key frames');
    expect(
      screen.getByRole('textbox', { name: 'Research notes' }),
    ).toHaveTextContent('The same clip was uploaded in 2019');
    expect(screen.getByText('Fact check request')).toBeInTheDocument();
    expect(screen.getByText(/streets under water/)).toBeInTheDocument();
    expect(screen.getByText('INTAKE-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('WhatsApp')).toBeInTheDocument();
    expect(await screen.findByText('Amina Diallo')).toBeInTheDocument();
  });

  it('saves only what changed, with the version it was looking at', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const claim = await screen.findByLabelText(/^Claim/);
    const save = button('Save draft');
    expect(save).toBeDisabled();
    fireEvent.change(claim, { target: { value: 'A sharper claim' } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText('Draft saved')).toBeInTheDocument();
    expect(called('UpdateStory')[0].variables).toEqual({
      input: { id: 's9', claim: 'A sharper claim', baseVersion: 1 },
    });
    await waitFor(() => expect(button('Save draft')).toBeDisabled());
    // what was typed stays: it is not put back to the old text while the story is read again
    expect(screen.getByLabelText(/^Claim/)).toHaveValue('A sharper claim');
  });

  it('files the story under a category, or takes it off', async () => {
    given({ categoryId: 'c1' });
    open(`/stories/${ID}/writing`);
    const select = await screen.findByRole('combobox', { name: 'Category' });
    fireEvent.keyDown(select, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'No category' }));
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toMatchObject({
      input: { categoryId: null },
    });
  });

  it('adds a reference as the next numbered line of the evidence', async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByLabelText(/^Claim/);
    fireEvent.click(
      screen.getAllByRole('button', { name: /Add reference/ })[0],
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Reference/Evidence',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    expect(
      within(dialog).getByText('Give the reference a title.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Title / Description'), {
      target: { value: 'City report' },
    });
    fireEvent.change(within(dialog).getByLabelText('URL or Source link'), {
      target: { value: 'https://city.example.org/report' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const evidence = screen.getAllByRole('textbox', {
      name: 'Evidence and references',
    })[0];
    await waitFor(() =>
      expect(evidence).toHaveTextContent('[2] City report (Media)'),
    );
    expect(evidence).toHaveTextContent('https://city.example.org/report');
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    const sent = (
      called('UpdateStory')[0].variables as {
        input: { evidenceAndReferences: string };
      }
    ).input;
    expect(sent.evidenceAndReferences).toContain('[2]');
    expect(sent.evidenceAndReferences).toContain('[1]');
  });

  it('goes on to the writing without anything saved when nothing was changed', async () => {
    given({ evidenceAndReferences: '' });
    const router = open(`/stories/${ID}/research`);
    await screen.findByRole('textbox', { name: 'Methodology' });
    fireEvent.click(button('Continue to writing'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`),
    );
    expect(called('UpdateStory')).toHaveLength(0);
  });

  it('says someone else saved first, and keeps what was typed', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const claim = await screen.findByLabelText(/^Claim/);
    fireEvent.change(claim, { target: { value: 'My version' } });
    state.failNext = {
      name: 'UpdateStory',
      error: new GraphqlError(
        'The story was changed by someone else',
        'CONFLICT',
      ),
    };
    fireEvent.click(button('Save draft'));
    expect(
      await screen.findByText(/Someone else saved this story/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Claim/)).toHaveValue('My version');
    expect(button('Save draft')).toBeEnabled();
  });

  it('asks before leaving with what was typed unsaved', async () => {
    given();
    const router = open(`/stories/${ID}/writing`);
    fireEvent.change(await screen.findByLabelText(/^Claim/), {
      target: { value: 'Not saved' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Leave without saving?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`);
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Leave without saving?' }),
      ).getByRole('button', {
        name: 'Leave',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('does not ask when moving between the steps', async () => {
    given();
    const router = open(`/stories/${ID}/writing`);
    fireEvent.change(await screen.findByLabelText(/^Claim/), {
      target: { value: 'Unsaved but staying' },
    });
    fireEvent.click(screen.getByRole('link', { name: '1. Research' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/research`),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is read only for someone who may not edit', async () => {
    given();
    open(`/stories/${ID}/research`, ['story.view']);
    const notes = await screen.findByRole('textbox', {
      name: 'Research notes',
    });
    expect(notes).toHaveAttribute('contenteditable', 'false');
    expect(button('Save draft')).toBeDisabled();
  });
});

describe('Writing the report', () => {
  it('shows the headline against its guide, and asks for what the API requires', async () => {
    given({ ratingJustification: '' });
    open(`/stories/${ID}/writing`);
    expect(await screen.findByText('12 / 90')).toBeInTheDocument();
    fireEvent.click(button('Submit for review'));
    expect(
      await screen.findByText(
        'This is needed before the report can be submitted.',
      ),
    ).toBeInTheDocument();
    expect(called('SubmitStoryForReview')).toHaveLength(0);
  });

  it('keeps the alt text of the picture with the draft', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const alt = await screen.findByLabelText('Alt text');
    fireEvent.change(alt, { target: { value: 'A flooded street' } });
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toEqual({
      input: { id: 's9', imageAltText: 'A flooded street', baseVersion: 1 },
    });
  });

  it('submits for review and goes on to it', async () => {
    given();
    const router = open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    fireEvent.click(button('Submit for review'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/review`),
    );
    expect(called('SubmitStoryForReview')).toHaveLength(1);
    expect(state.stories.find((s) => s.id === 's9')?.status).toBe(
      'READY_FOR_REVIEW',
    );
  });

  it('saves what changed before it submits', async () => {
    given();
    open(`/stories/${ID}/writing`);
    fireEvent.change(await screen.findByLabelText(/^Headline/), {
      target: { value: 'No, the clip is old' },
    });
    fireEvent.click(button('Submit for review'));
    await waitFor(() => expect(called('SubmitStoryForReview')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toMatchObject({
      input: { title: 'No, the clip is old', baseVersion: 1 },
    });
  });

  it('cannot be submitted before someone has the story', async () => {
    given({ status: 'PENDING', assignee: null });
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    expect(button('Submit for review')).toBeDisabled();
    expect(
      screen.getByText('Give the story to someone before it is submitted'),
    ).toBeInTheDocument();
  });

  it("shows the API's own reason when it refuses", async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    state.failNext = {
      name: 'SubmitStoryForReview',
      error: new GraphqlError('The story is changing', 'CONFLICT'),
    };
    fireEvent.click(button('Submit for review'));
    expect(
      await screen.findByText('The story is changing'),
    ).toBeInTheDocument();
  });

  it('lists the editorial criteria for reference', async () => {
    given();
    open(`/stories/${ID}/writing`);
    expect(
      await screen.findByText('The headline matches the verdict'),
    ).toBeInTheDocument();
  });
});

describe('Editorial review', () => {
  it('sets the verdict when one is chosen', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    fireEvent.click(await screen.findByRole('radio', { name: /Correct/ }));
    await waitFor(() => expect(called('SetStoryVerdict')).toHaveLength(1));
    expect(called('SetStoryVerdict')[0].variables).toEqual({
      id: 's9',
      verdictId: 'v2',
    });
    // the story is read again, and the choice is the one shown
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: /Correct/ })).toBeChecked(),
    );
  });

  it('approves only when every criterion is ticked, saving the ticks one after the other', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    const router = open(`/stories/${ID}/review`);
    const approve = await screen.findByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    expect(await screen.findByText('0 of 3 checked')).toBeInTheDocument();
    for (const name of [
      'The headline matches the verdict',
      'Every finding is backed by a cited reference',
      'The wording is clear and neutral',
    ]) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }
    await waitFor(() => expect(approve).toBeEnabled());
    const last = called('SetStoryReviewChecks').at(-1)?.variables as {
      checks: { criterionId: string; checked: boolean }[];
    };
    expect(last.checks).toEqual([
      { criterionId: 'r1', checked: true },
      { criterionId: 'r2', checked: true },
      { criterionId: 'r3', checked: true },
    ]);
    fireEvent.click(approve);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/approval`),
    );
    expect(called('ApproveStoryReview')).toHaveLength(1);
  });

  it('shows the ticks the story already has', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    state.ticks.s9 = ['r1', 'r3'];
    open(`/stories/${ID}/review`);
    await waitFor(() =>
      expect(screen.getByText('2 of 3 checked')).toBeInTheDocument(),
    );
    expect(
      screen.getByRole('checkbox', {
        name: 'Every finding is backed by a cited reference',
      }),
    ).not.toBeChecked();
  });

  it('sends the story back only with notes, and the notes travel as the remark', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    const router = open(`/stories/${ID}/review`);
    fireEvent.click(
      await screen.findByRole('button', { name: /Send back to fact-checker/ }),
    );
    expect(
      screen.getByText(
        'Write what should change before sending the story back.',
      ),
    ).toBeInTheDocument();
    expect(called('MoveStoryBack')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Review notes'), {
      target: { value: 'Add the date' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Send back to fact-checker/ }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`),
    );
    expect(called('MoveStoryBack')[0].variables).toEqual({
      id: 's9',
      toStatus: 'IN_PROGRESS',
      remark: 'Add the date',
    });
  });

  it('offers no review to someone who may not review', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`, ['story.view']);
    expect(
      await screen.findByText('You cannot review this story'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Approve' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('checkbox', {
        name: 'The headline matches the verdict',
      }),
    ).toBeDisabled();
  });

  it('says so when the story is not waiting for review', async () => {
    given({ status: 'IN_PROGRESS' });
    open(`/stories/${ID}/review`);
    expect(
      await screen.findByText('This story is not waiting for review'),
    ).toBeInTheDocument();
  });
});

describe('Final approval and publishing', () => {
  const ready = () =>
    given({ status: 'FINAL_APPROVAL', verdictId: 'v1', categoryId: 'c1' });

  it('shows the verdict and the previews of the saved story', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Misleading', { selector: 'b' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Story preview')).toBeInTheDocument();
    expect(screen.getByText('Website card preview')).toBeInTheDocument();
    expect(screen.getByText('Meta card previews')).toBeInTheDocument();
    expect((await screen.findAllByText(/Default/))[0]).toBeInTheDocument();
  });

  it('publishes only after the quality check, with a confirmation, and shows the progress', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    const publish = await screen.findByRole('button', {
      name: 'Publish to website',
    });
    expect(publish).toBeDisabled();
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    expect(screen.getByText('5 of 5 checked')).toBeInTheDocument();
    expect(publish).toBeEnabled();
    fireEvent.click(publish);
    const dialog = await screen.findByRole('dialog', {
      name: 'Publish fact-check',
    });
    expect(
      within(dialog).getByText('5 of 5 final quality checks passed'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Confirm and publish' }),
    );
    // step 4 now shows what follows publishing, in the same place
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Final quality check')).not.toBeInTheDocument();
    expect(called('PublishStory')[0].variables).toEqual({ id: 's9' });
  });

  it('cannot publish when no website is set up', async () => {
    ready();
    state.publishingConfigured = false;
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('No website is set up to publish to'),
    ).toBeInTheDocument();
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    expect(button('Publish to website')).toBeDisabled();
  });

  it('returns the story for corrections with a remark', async () => {
    ready();
    const router = open(`/stories/${ID}/approval`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Return for corrections' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Return for corrections',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Return for corrections' }),
    );
    expect(within(dialog).getByText(/Write a remark/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Remark/), {
      target: { value: 'Fix the headline' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Return for corrections' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/review`),
    );
    expect(called('MoveStoryBack')[0].variables).toEqual({
      id: 's9',
      toStatus: 'READY_FOR_REVIEW',
      remark: 'Fix the headline',
    });
  });

  it('archives the story from here', async () => {
    ready();
    const router = open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive Story' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Archive story' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/trash/stories'),
    );
    expect(called('ArchiveStory')[0].variables).toEqual({ id: 's9' });
  });

  it('is only to look at for someone who cannot publish', async () => {
    ready();
    open(`/stories/${ID}/approval`, ['story.view']);
    expect(
      await screen.findByText('Only a supervisor can publish'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Publish to website' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Archive' }),
    ).not.toBeInTheDocument();
  });
});

describe('after publishing', () => {
  it('shows the address, a post text to share, and copies the link', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    const written = vi.fn();
    Object.assign(navigator, { clipboard: { writeText: written } });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Link')).toHaveValue(
      'https://site.example.org/fact-checks/water',
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Post text')).toHaveValue(
        'FACT-CHECK: Water safety. Verdict: Misleading. Read how we checked it:',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(written).toHaveBeenCalledWith(
      'https://site.example.org/fact-checks/water',
    );
  });

  it('says it is on its way while the website has not got it', async () => {
    given({
      status: 'FINAL_APPROVAL',
      publication: { ...published, state: 'WORKING', url: null, attempts: 2 },
    });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Publishing to the website'),
    ).toBeInTheDocument();
  });

  it('says why it failed, and tries again', async () => {
    given({
      status: 'FINAL_APPROVAL',
      publication: {
        ...published,
        state: 'FAILED',
        url: null,
        lastError: 'The site refused the picture',
      },
    });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('The site refused the picture'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(called('RetryStoryPublication')).toHaveLength(1),
    );
  });

  it('takes it off the website only with a remark', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Unpublish' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Unpublish story',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    expect(within(dialog).getByText(/Write a remark/)).toBeInTheDocument();
    expect(called('UnpublishStory')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/Remark/), {
      target: { value: 'Wrong verdict' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(called('UnpublishStory')).toHaveLength(1));
    expect(called('UnpublishStory')[0].variables).toEqual({
      id: 's9',
      remark: 'Wrong verdict',
    });
  });

  it('words the banner with a link to the public site, and has the closing buttons and no folder', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    await screen.findByText('Published on the iVerify website');
    expect(screen.getByRole('link', { name: 'Public site' })).toHaveAttribute(
      'href',
      'https://site.example.org/fact-checks/water',
    );
    expect(
      screen.getByRole('link', { name: 'View on website' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Folder')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Back to stories' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Unpublish' }),
    ).toBeInTheDocument();
  });

  it('dates the research row by the last save of the research fields', async () => {
    given({
      status: 'PUBLISHED',
      publication: published,
      researchSavedAt: '2026-10-12T08:05:00Z',
    });
    open(`/stories/${ID}/approval`);
    await screen.findByText('Published on the iVerify website');
    expect(screen.getByText('Research')).toBeInTheDocument();
    expect(screen.getByText(/12 Oct/)).toBeInTheDocument();
  });

  it('offers no way to take it off to someone who may not', async () => {
    given({ status: 'PUBLISHED', publication: published });
    open(`/stories/${ID}/approval`, ['story.view']);
    await screen.findByText('Published on the iVerify website');
    expect(
      screen.queryByRole('button', { name: 'Unpublish' }),
    ).not.toBeInTheDocument();
  });

  it('shows a story that was taken off as a final approval again, and publishes it again', async () => {
    given({
      status: 'UNPUBLISHED',
      verdictId: 'v1',
      publication: {
        ...published,
        action: 'UNPUBLISH',
        remark: 'Wrong verdict',
        url: null,
      },
    });
    open(`/stories/${ID}/approval`);
    expect(await screen.findByText('Final quality check')).toBeInTheDocument();
    expect(
      screen.getByText('This story was taken off the website: Wrong verdict'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit content' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeInTheDocument();
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Publish to website' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Publish fact-check',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Confirm and publish' }),
    );
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    // it was returned to final approval first, then published
    expect(called('MoveStoryBack')[0].variables).toMatchObject({
      id: 's9',
      toStatus: 'FINAL_APPROVAL',
    });
    expect(called('PublishStory')).toHaveLength(1);
  });

  it('is a final approval again as soon as the story is taken off the website', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Unpublish' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Unpublish story',
    });
    fireEvent.change(within(dialog).getByLabelText(/Remark/), {
      target: { value: 'Wrong verdict' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    expect(await screen.findByText('Final quality check')).toBeInTheDocument();
    expect(screen.getAllByText('Final approval').length).toBeGreaterThan(0);
    expect(screen.queryByText('Unpublished')).not.toBeInTheDocument();
  });

  it('the old address of the page after publishing leads to step 4', async () => {
    given({ status: 'PUBLISHED', publication: published });
    const router = open(`/stories/${ID}/published`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/approval`),
    );
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
  });
});
