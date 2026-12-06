import { describe, it, expect } from 'vitest';
import {
  deriveEpisodeFromFilename,
  detectStageBuilderCSV,
  extractStageBuilderCharacters,
  hasManyEmptyStageBuilderCharacterRows,
  processStageBuilderCSV,
} from '../csvProcessor.js';

describe('Stage Builder CSV detection', () => {
  it('detects the EN-based script layout without an actor column', () => {
    const csv =
      '#,TIMECODE,CHARACTER,EN,SRT CHANGE,SUBTITLE (IF USED MARK SRT CHANGE),CN';

    expect(detectStageBuilderCSV(csv)).toBe(true);
  });

  it('does not detect the legacy actor layout', () => {
    const csv = 'EP,CUE,Character,Actor,Timecode Start';

    expect(detectStageBuilderCSV(csv)).toBe(false);
  });

  it('uses column index 2 for Stage Builder character names', () => {
    const csv =
      'CUE,TIMECODE,CHARACTER,EN,SRT CHANGE,SUBTITLE (IF USED MARK SRT CHANGE),CN,,Character,Actor,Cues';

    expect(detectStageBuilderCSV(csv)).toBe(true);

    const rows = `CUE,TIMECODE,Character,EN
1,"00:01:33,850 --> 00:01:36,490",Diao Juhua,My line.
2,"00:01:36,490 --> 00:01:37,530",Cai Sufen,Another line.`;

    expect(extractStageBuilderCharacters(rows)).toEqual([
      'Diao Juhua',
      'Cai Sufen',
    ]);

    const episodes = processStageBuilderCSV(rows, ['Cai Sufen'], '10');
    expect(episodes.get('10').markers).toEqual(['M2,Cai Sufen,1:36.490']);
  });

  it('filters Stage Builder cues by character name', () => {
    const csv = `CUE,TIMECODE,CHARACTER,EN
1,"00:01:33,850 --> 00:01:36,490",Diao Juhua,My line.
2,"00:01:36,490 --> 00:01:37,530",Cai Sufen,Another line.
3,"00:01:37,530 --> 00:01:38,330",Diao Juhua,My other line.`;

    const episodes = processStageBuilderCSV(csv, ['Diao Juhua'], '10');

    expect(episodes.get('10').markers).toEqual([
      'M1,Diao Juhua,1:33.850',
      'M3,Diao Juhua,1:37.530',
    ]);
  });

  it('uses the previous character when a Stage Builder cue has a blank character', () => {
    const csv = `CUE,TIMECODE,CHARACTER,EN
1,"00:01:33,850 --> 00:01:36,490",Diao Juhua,My line.
2,"00:01:36,490 --> 00:01:37,530",,Continued line.
3,"00:01:37,530 --> 00:01:38,330",Cai Sufen,Another line.
4,"00:01:38,330 --> 00:01:39,000",,Continued again.`;

    const episodes = processStageBuilderCSV(csv, ['Diao Juhua'], '10');

    expect(episodes.get('10').markers).toEqual([
      'M1,Diao Juhua,1:33.850',
      'M2,Diao Juhua,1:36.490',
    ]);
  });

  it('offers empty-row filling when at least 10% of cue rows have no character', () => {
    const csv = `CUE,TIMECODE,CHARACTER,EN
1,00:00:01.000,Diao Juhua,Line.
2,00:00:02.000,,Line.
3,00:00:03.000,Cai Sufen,Line.
4,00:00:04.000,Cai Sufen,Line.
5,00:00:05.000,Cai Sufen,Line.
6,00:00:06.000,Cai Sufen,Line.
7,00:00:07.000,Cai Sufen,Line.
8,00:00:08.000,Cai Sufen,Line.
9,00:00:09.000,Cai Sufen,Line.
10,00:00:10.000,Cai Sufen,Line.`;

    expect(hasManyEmptyStageBuilderCharacterRows(csv)).toBe(true);
    expect(
      hasManyEmptyStageBuilderCharacterRows(
        `${csv}\n11,00:00:11.000,Cai Sufen,Line.`
      )
    ).toBe(false);
  });

  it('leaves blank character fields unchanged when filling is turned off', () => {
    const csv = `CUE,TIMECODE,CHARACTER,EN
1,"00:01:33,850 --> 00:01:36,490",Diao Juhua,My line.
2,"00:01:36,490 --> 00:01:37,530",,Continued line.`;

    const episodes = processStageBuilderCSV(csv, [], '10', false);

    expect(episodes.get('10').markers).toEqual([
      'M1,Diao Juhua,1:33.850',
      'M2,,1:36.490',
    ]);
  });

  it('derives the episode number from a Stage Builder filename', () => {
    expect(deriveEpisodeFromFilename('68. Stage Builder - 10.csv')).toBe('10');
  });

  it('extracts unique character names for the multi-select', () => {
    const csv = `CUE,TIMECODE,CHARACTER,EN
1,"00:01:33,850 --> 00:01:36,490",Diao Juhua,My line.
2,"00:01:36,490 --> 00:01:37,530",Cai Sufen,Another line.
3,"00:01:37,530 --> 00:01:38,330",Diao Juhua,My other line.`;

    expect(extractStageBuilderCharacters(csv)).toEqual([
      'Diao Juhua',
      'Cai Sufen',
    ]);
  });
});
