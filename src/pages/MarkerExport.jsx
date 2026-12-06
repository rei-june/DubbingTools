import { useState } from 'react';
import {
  Container,
  Paper,
  TextInput,
  MultiSelect,
  FileInput,
  Button,
  Checkbox,
  Group,
  Stack,
  Alert,
  Loader,
  Text,
} from '@mantine/core';
import { IconAlertCircle, IconCheck, IconUpload } from '@tabler/icons-react';
import JSZip from 'jszip';
import {
  deriveEpisodeFromFilename,
  detectStageBuilderCSV,
  extractStageBuilderCharacters,
  hasManyEmptyStageBuilderCharacterRows,
  processCSV,
  processStageBuilderCSV,
} from '../utils/csvProcessor';

export function MarkerExport() {
  const [file, setFile] = useState(null);
  const [actorName, setActorName] = useState('');
  const [characters, setCharacters] = useState('');
  const [characterOptions, setCharacterOptions] = useState([]);
  const [selectedCharacters, setSelectedCharacters] = useState([]);
  const [stageBuilderFormat, setStageBuilderFormat] = useState(null);
  const [showFillEmptyRows, setShowFillEmptyRows] = useState(false);
  const [fillEmptyRows, setFillEmptyRows] = useState(true);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: null, message: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!file) {
      setStatus({ type: 'error', message: 'Please select a CSV file' });
      return;
    }

    let csvContent;
    let detectedFormat;
    try {
      csvContent = await file.text();
      detectedFormat = detectStageBuilderCSV(csvContent);
      setStageBuilderFormat(detectedFormat);
    } catch (err) {
      setStatus({ type: 'error', message: `Error: ${err.message}` });
      return;
    }

    if (!detectedFormat && !actorName.trim()) {
      setStatus({ type: 'error', message: 'Please enter an actor name' });
      return;
    }

    setLoading(true);
    setStatus({ type: null, message: '' });

    try {
      const characterFilter = detectedFormat
        ? selectedCharacters
        : characters
            .split(',')
            .map((c) => c.trim())
            .filter((c) => c.length > 0);

      const episodes = detectedFormat
        ? processStageBuilderCSV(
            csvContent,
            characterFilter,
            deriveEpisodeFromFilename(file.name),
            fillEmptyRows
          )
        : processCSV(csvContent, actorName, characterFilter);

      if (episodes.size === 0) {
        setStatus({
          type: 'error',
          message: 'No data found matching the filters',
        });
        setLoading(false);
        return;
      }

      // Create ZIP file
      const zip = new JSZip();

      const baseName = file.name.replace(/\.csv$/i, '');

      if (!detectedFormat) {
        let total = 0;
        for (const [, data] of episodes.entries()) {
          total += data.markers.length;
        }

        const stats = new Map();
        let cumulative = 0;
        for (const [ep, data] of episodes.entries()) {
          cumulative += data.markers.length;
          stats.set(ep, {
            markerCount: data.markers.length,
            cumulative,
            percentage: ((cumulative / total) * 100).toFixed(2),
          });
        }

        const statsHeader = `Episode,Marker Count,Cumulative Count,Percentage Done (${total})`;
        const statsLines = [statsHeader];
        for (const [ep, stat] of stats.entries()) {
          statsLines.push(
            `${ep},${stat.markerCount},${stat.cumulative},${stat.percentage}`
          );
        }
        zip.file(`${baseName}-stats.csv`, statsLines.join('\n') + '\n');
      }

      // Add marker CSV files for each episode
      for (const [ep, data] of episodes.entries()) {
        const paddedEp = ep.padStart(2, '0');
        const header = '#,Name,Start';
        const content = [header].concat(data.markers).join('\n') + '\n';
        zip.file(`${paddedEp}-markers.csv`, content);
      }

      const zipBuffer = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBuffer);
      const a = document.createElement('a');
      a.href = url;

      // Generate zip filename from CSV name and actor filter
      const filterName = detectedFormat
        ? selectedCharacters.join('_') || 'all_characters'
        : actorName;
      const zipFileName = `${baseName}_${filterName.replace(/\s+/g, '_')}_markers.zip`;
      a.download = zipFileName;

      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      document.body.removeChild(a);

      setStatus({
        type: 'success',
        message: `✓ Generated ${episodes.size} marker CSV files and stats! Download started.`,
      });
      setFile(null);
      setActorName('');
      setCharacters('');
      setSelectedCharacters([]);
      setCharacterOptions([]);
      setStageBuilderFormat(null);
      setShowFillEmptyRows(false);
      setFillEmptyRows(true);
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', message: `Error: ${err.message}` });
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setActorName('');
    setCharacters('');
    setSelectedCharacters([]);
    setCharacterOptions([]);
    setStageBuilderFormat(null);
    setShowFillEmptyRows(false);
    setFillEmptyRows(true);
    setStatus({ type: null, message: '' });
  };

  const handleFileChange = async (selectedFile) => {
    setFile(selectedFile);
    setStageBuilderFormat(null);
    setSelectedCharacters([]);
    setCharacterOptions([]);
    setShowFillEmptyRows(false);
    setFillEmptyRows(true);
    setStatus({ type: null, message: '' });

    if (!selectedFile) {
      return;
    }

    try {
      const csvContent = await selectedFile.text();
      const detectedFormat = detectStageBuilderCSV(csvContent);
      setStageBuilderFormat(detectedFormat);
      if (detectedFormat) {
        setCharacterOptions(extractStageBuilderCharacters(csvContent));
        setShowFillEmptyRows(hasManyEmptyStageBuilderCharacterRows(csvContent));
      }
    } catch (err) {
      setStatus({ type: 'error', message: `Error: ${err.message}` });
    }
  };

  return (
    <Container size="sm" py="xl">
      <Paper p="lg" radius="md" withBorder>
        <Stack gap="lg">
          <div>
            <Text size="lg" fw={700} mb="xs">
              Marker CSV Generator
            </Text>
            <Text size="sm" c="dimmed">
              <ol>
                <li>Download the show&apos;s CSV from the correct tab.</li>
                <li>
                  Upload it, choose an actor or characters, then download and
                  import the markers into Reaper.
                </li>
              </ol>
            </Text>
          </div>

          <form onSubmit={handleSubmit}>
            <Stack gap="md">
              <FileInput
                label="CSV File"
                placeholder="Show Name.csv"
                icon={<IconUpload size={14} />}
                accept=".csv"
                value={file}
                onChange={handleFileChange}
                required
              />

              {file &&
                stageBuilderFormat !== null &&
                (stageBuilderFormat ? (
                  <MultiSelect
                    label="Characters"
                    placeholder="All characters"
                    data={characterOptions}
                    value={selectedCharacters}
                    onChange={setSelectedCharacters}
                    searchable
                    clearable
                  />
                ) : (
                  <>
                    <TextInput
                      label="Actor Name"
                      placeholder="e.g., Rei June"
                      value={actorName}
                      onChange={(e) => setActorName(e.currentTarget.value)}
                      required
                      description="Filter markers by this actor name"
                    />

                    <TextInput
                      label="Characters (Optional)"
                      placeholder="e.g., Character1, Character2"
                      value={characters}
                      onChange={(e) => setCharacters(e.currentTarget.value)}
                      description="Comma-separated list. Leave blank for all characters"
                    />
                  </>
                ))}

              {stageBuilderFormat && showFillEmptyRows && (
                <Checkbox
                  label="Include blank character rows"
                  description="Sometimes our character column hasn't been filled in completely."
                  checked={fillEmptyRows}
                  onChange={(event) =>
                    setFillEmptyRows(event.currentTarget.checked)
                  }
                />
              )}

              {status.message && (
                <Alert
                  icon={
                    status.type === 'error' ? (
                      <IconAlertCircle size={16} />
                    ) : (
                      <IconCheck size={16} />
                    )
                  }
                  title={status.type === 'error' ? 'Error' : 'Success'}
                  color={status.type === 'error' ? 'red' : 'green'}
                >
                  {status.message}
                </Alert>
              )}

              <Group justify="flex-end" gap="sm">
                <Button
                  variant="default"
                  onClick={handleReset}
                  disabled={loading}
                >
                  Clear
                </Button>
                <Button
                  type="submit"
                  disabled={loading || !file || stageBuilderFormat === null}
                  leftSection={loading ? <Loader size={16} /> : null}
                >
                  {loading ? 'Downloading...' : 'Download'}
                </Button>
              </Group>
            </Stack>
          </form>
        </Stack>
      </Paper>
    </Container>
  );
}
