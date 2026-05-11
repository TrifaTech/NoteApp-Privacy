import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState, useEffect } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { Note, useNotes } from '@/contexts/NotesContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function HomeScreen() {
  const router = useRouter();
  const { notes, deleteNote, togglePin, toggleArchive, getNote } = useNotes();
  const { isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [isViewModeLoaded, setIsViewModeLoaded] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number; isAbove?: boolean } | null>(null);
  const [selectedNoteForMenu, setSelectedNoteForMenu] = useState<Note | null>(null);
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{ visible: boolean; note: Note | null }>({ visible: false, note: null });
  const [shareModal, setShareModal] = useState<{ visible: boolean; note: Note | null }>({ visible: false, note: null });
  const [BannerAdComponent, setBannerAdComponent] = useState<React.ComponentType | null>(null);

  // Defer AdMob load until after first paint to avoid launch crash (native module init after UI is ready)
  useEffect(() => {
    if (Platform.OS === 'web') return;
    setBannerAdComponent(() => require('@/components/BannerAd').BannerAd);
  }, []);

  // Load saved view mode on mount
  useEffect(() => {
    const loadViewMode = async () => {
      try {
        const savedViewMode = await AsyncStorage.getItem('viewMode');
        if (savedViewMode === 'list' || savedViewMode === 'grid') {
          setViewMode(savedViewMode);
        }
      } catch (error) {
        console.error('Error loading view mode:', error);
      } finally {
        setIsViewModeLoaded(true);
      }
    };
    loadViewMode();
  }, []);

  // Save view mode whenever it changes
  const handleViewModeChange = async (newMode: 'list' | 'grid') => {
    setViewMode(newMode);
    try {
      await AsyncStorage.setItem('viewMode', newMode);
    } catch (error) {
      console.error('Error saving view mode:', error);
    }
  };

  const filteredNotes = notes
    .filter(
      (note) => {
        // Show archived notes if showArchived is true, otherwise show non-archived notes
        const matchesArchiveFilter = showArchived ? note.isArchived : !note.isArchived;
        const matchesSearch = note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          note.content.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesArchiveFilter && matchesSearch;
      }
    )
    .sort((a, b) => {
      // First sort by pinned status (pinned notes first)
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      // Then sort by updatedAt (most recent first)
      return b.updatedAt - a.updatedAt;
    });

  const handleDeleteNote = async (noteId: string) => {
    try {
      console.log('Deleting note:', noteId);
      await deleteNote(noteId);
      console.log('Note deleted successfully');
      setOpenMenuId(null);
    } catch (error) {
      console.error('Error deleting note:', error);
      Alert.alert('Error', 'Failed to delete note. Please try again.');
    }
  };

  const handleShareNote = async (note: Note) => {
    // Show share modal first
    setShareModal({ visible: true, note: note });
  };

  const executeShare = async (note: Note) => {
    try {
      // Build the share text with title and content
      let shareText = `📝 ${note.title || 'Untitled Note'}\n\n`;
      
      if (note.content) {
        shareText += `${note.content}\n\n`;
      }
      
      // Add attachments information if any
      if (note.attachments && note.attachments.length > 0) {
        shareText += `📎 Attachments (${note.attachments.length}):\n`;
        note.attachments.forEach((attachment, index) => {
          shareText += `  ${index + 1}. ${attachment.name}\n`;
        });
        shareText += '\n';
      }
      
      // Add voice notes information if any
      if (note.voiceNotes && note.voiceNotes.length > 0) {
        shareText += `🎤 Voice Notes (${note.voiceNotes.length})\n\n`;
      }
      
      // Add date information
      const noteDate = formatDate(note.updatedAt);
      shareText += `📅 Created: ${noteDate}\n`;
      
      // Share options
      const shareOptions = {
        message: shareText,
        title: note.title || 'Untitled Note',
      };
      
      // Close the share modal
      setShareModal({ visible: false, note: null });
      
      const result = await Share.share(shareOptions);
      
      if (result.action === Share.sharedAction) {
        // Successfully shared
        console.log('Note shared successfully');
      } else if (result.action === Share.dismissedAction) {
        // User dismissed the share dialog
        console.log('Share dialog dismissed');
      }
    } catch (error: any) {
      console.error('Error sharing note:', error);
      Alert.alert(
        'Share Error',
        error.message || 'Failed to share note. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleTogglePin = (note: Note) => {
    togglePin(note.id);
    setOpenMenuId(null);
  };

  const handleExportToDocs = async (note: Note) => {
    try {
      console.log('=== Starting DOC Export ===');
      console.log('Note received:', note?.id, note?.title);
      
      // Validate note data and get the complete note from context
      if (!note || !note.id) {
        console.error('Note data is missing');
        Alert.alert('Error', 'Note data is missing. Please try again.');
        return;
      }

      // Get the complete note from context to ensure we have all data
      const fullNote = getNote(note.id) || note;
      
      if (!fullNote) {
        console.error('Note not found in context');
        Alert.alert('Error', 'Note not found. Please try again.');
        return;
      }

      console.log('Full note retrieved:', {
        id: fullNote.id,
        title: fullNote.title,
        contentLength: fullNote.content?.length || 0,
        hasAttachments: !!fullNote.attachments?.length,
        hasVoiceNotes: !!fullNote.voiceNotes?.length,
      });

      // Format dates
      const createdDate = new Date(fullNote.createdAt).toLocaleString();
      const updatedDate = fullNote.updatedAt !== fullNote.createdAt 
        ? new Date(fullNote.updatedAt).toLocaleString() 
        : null;

      // Create RTF (Rich Text Format) content that can be opened in Word and other editors
      const noteTitle = fullNote.title || 'Untitled Note';
      const noteContent = fullNote.content || 'No content';
      
      // RTF format - simple but compatible with Word
      let rtfContent = `{\\rtf1\\ansi\\deff0 {\\fonttbl {\\f0 Times New Roman;}}\n`;
      rtfContent += `{\\colortbl;\\red233\\green30\\blue99;}\n`; // Pink color for title
      rtfContent += `\\f0\\fs24\n\n`;
      
      // Title in bold and pink - escape special RTF characters
      const escapedTitle = noteTitle.replace(/[\\{}]/g, '\\\\$&');
      rtfContent += `{\\b\\f0\\fs32\\cf1 ${escapedTitle}}\\par\n\\par\n`;
      
      // Content - escape and preserve line breaks
      const escapedContent = noteContent.replace(/[\\{}]/g, '\\\\$&').replace(/\n/g, '\\par\n');
      rtfContent += `{\\f0\\fs24 ${escapedContent}}\\par\n\\par\n`;
      
      // Attachments
      if (fullNote.attachments && fullNote.attachments.length > 0) {
        rtfContent += `{\\b Attachments (${fullNote.attachments.length}):}\\par\n`;
        fullNote.attachments.forEach(att => {
          const escapedName = att.name.replace(/[\\{}]/g, '\\\\$&');
          rtfContent += `\\bullet ${escapedName}\\par\n`;
        });
        rtfContent += `\\par\n`;
      }
      
      // Voice notes
      if (fullNote.voiceNotes && fullNote.voiceNotes.length > 0) {
        rtfContent += `{\\b Voice Notes (${fullNote.voiceNotes.length})}\\par\n\\par\n`;
      }
      
      // Metadata
      rtfContent += `{\\b Created:} ${createdDate}\\par\n`;
      if (updatedDate) {
        rtfContent += `{\\b Updated:} ${updatedDate}\\par\n`;
      }
      
      rtfContent += `}`;

      console.log('RTF content generated, length:', rtfContent.length);

      // Check if documentDirectory is available
      const documentDir = FileSystem.documentDirectory;
      console.log('Document directory:', documentDir);
      
      if (!documentDir) {
        // If documentDirectory is not available, use cacheDirectory as fallback
        const cacheDir = FileSystem.cacheDirectory;
        console.log('Document directory not available, using cache:', cacheDir);
        if (!cacheDir) {
          // Last resort: share as text content directly
          console.log('No file system available, sharing as text');
          const textContent = `${noteTitle}\n\n${noteContent}\n\nCreated: ${createdDate}${updatedDate ? `\nUpdated: ${updatedDate}` : ''}`;
          await Share.share({
            message: textContent,
            title: noteTitle,
          });
          Alert.alert('Success', 'Document content shared successfully!');
          return;
        }
        // Use cache directory
        const safeTitle = noteTitle.replace(/[^a-z0-9]/gi, '_').substring(0, 50) || 'Untitled_Note';
        const fileName = `${safeTitle}_${Date.now()}.docx`;
        const fileUri = `${cacheDir}${fileName}`;
        console.log('File URI (cache):', fileUri);
        
        await FileSystem.writeAsStringAsync(fileUri, rtfContent);
        
        // Share from cache
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            dialogTitle: `Export ${note.title || 'Untitled Note'}`,
          });
          Alert.alert('Success', 'Document exported and shared successfully!');
        } else {
          const textContent = `${noteTitle}\n\n${noteContent}\n\nCreated: ${createdDate}${updatedDate ? `\nUpdated: ${updatedDate}` : ''}`;
          await Share.share({
            message: textContent,
            title: noteTitle,
          });
          Alert.alert('Success', 'Document content shared successfully!');
        }
        return;
      }

      // Create a safe filename
      const safeTitle = noteTitle.replace(/[^a-z0-9]/gi, '_').substring(0, 50) || 'Untitled_Note';
      const fileName = `${safeTitle}_${Date.now()}.docx`;
      const fileUri = `${documentDir}${fileName}`;

      console.log('File URI:', fileUri);

      // Write the file - expo-file-system writeAsStringAsync defaults to UTF8
      console.log('Writing file...');
      await FileSystem.writeAsStringAsync(fileUri, rtfContent);

      console.log('File written successfully');

      // Verify file exists
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      console.log('File info:', fileInfo);
      
      if (!fileInfo.exists) {
        throw new Error('File was not created successfully');
      }

      // Share the DOC file
      console.log('Checking sharing availability...');
      const isSharingAvailable = await Sharing.isAvailableAsync();
      console.log('Sharing available:', isSharingAvailable);
      
      if (isSharingAvailable) {
        console.log('Sharing is available, sharing file...');
        try {
          const shareResult = await Sharing.shareAsync(fileUri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            dialogTitle: `Export ${note.title || 'Untitled Note'}`,
            UTI: 'org.openxmlformats.wordprocessingml.document', // iOS UTI for DOCX
          });
          console.log('Share result:', shareResult);
          Alert.alert('Success', 'Document exported and shared successfully!');
        } catch (shareError: any) {
          console.error('Error sharing file:', shareError);
          // Fallback: try sharing as plain text
          try {
            const textContent = `${noteTitle}\n\n${noteContent}\n\nCreated: ${createdDate}${updatedDate ? `\nUpdated: ${updatedDate}` : ''}`;
            await Share.share({
              message: textContent,
              title: noteTitle,
            });
            Alert.alert('Success', 'Document content shared successfully!');
          } catch (fallbackError: any) {
            console.error('Fallback share error:', fallbackError);
            Alert.alert('Info', `Document saved at: ${fileUri}\nYou can find it in your device's file manager.`);
          }
        }
      } else {
        console.log('Sharing not available, using Share API...');
        // Fallback to Share API
        try {
          const textContent = `${noteTitle}\n\n${noteContent}\n\nCreated: ${createdDate}${updatedDate ? `\nUpdated: ${updatedDate}` : ''}`;
          await Share.share({
            message: textContent,
            title: noteTitle,
          });
          Alert.alert('Success', 'Document content shared successfully!');
        } catch (shareError: any) {
          console.error('Share API error:', shareError);
          Alert.alert('Info', `Document saved at: ${fileUri}\nYou can find it in your device's file manager.`);
        }
      }

      console.log('=== DOC Export Complete ===');
    } catch (error: any) {
      console.error('=== DOC Export Error ===');
      console.error('Error details:', error);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      Alert.alert(
        'Export Error',
        error.message || 'Failed to export note to document. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleExportToPDF = async (note: Note) => {
    try {
      // Validate note data and get the complete note from context
      if (!note || !note.id) {
        Alert.alert('Error', 'Note data is missing. Please try again.');
        return;
      }

      // Get the complete note from context to ensure we have all data
      const fullNote = getNote(note.id) || note;
      
      if (!fullNote) {
        Alert.alert('Error', 'Note not found. Please try again.');
        return;
      }

      console.log('Exporting note to PDF:', {
        id: fullNote.id,
        title: fullNote.title,
        contentLength: fullNote.content?.length || 0,
        hasAttachments: !!fullNote.attachments?.length,
        hasVoiceNotes: !!fullNote.voiceNotes?.length,
      });

      // Escape HTML special characters properly
      const escapeHtml = (text: string) => {
        if (!text) return '';
        return String(text)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      };

      // Get note data from fullNote - ensure we have valid strings
      const noteTitle = escapeHtml(fullNote.title || 'Untitled Note');
      const noteContent = escapeHtml(fullNote.content || 'No content');
      
      console.log('Note content being exported:', {
        title: noteTitle.substring(0, 50),
        contentPreview: noteContent.substring(0, 100),
        fullContentLength: noteContent.length,
      });
      
      // Build attachments list
      let attachmentsHtml = '';
      if (fullNote.attachments && fullNote.attachments.length > 0) {
        attachmentsHtml = `
          <div class="attachments">
            <strong>Attachments (${fullNote.attachments.length}):</strong>
            ${fullNote.attachments.map(att => 
              `<div class="attachment-item">• ${escapeHtml(att.name)}</div>`
            ).join('')}
          </div>
        `;
      }

      // Build voice notes list
      let voiceNotesHtml = '';
      if (fullNote.voiceNotes && fullNote.voiceNotes.length > 0) {
        voiceNotesHtml = `
          <div class="attachments">
            <strong>Voice Notes (${fullNote.voiceNotes.length})</strong>
          </div>
        `;
      }

      // Format dates
      const createdDate = new Date(fullNote.createdAt).toLocaleString();
      const updatedDate = fullNote.updatedAt !== fullNote.createdAt 
        ? new Date(fullNote.updatedAt).toLocaleString() 
        : null;

      // Build complete HTML content for PDF - ensure it's a complete, standalone document
      // Use inline styles and minimal dependencies to avoid rendering issues
      const htmlContent = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>${noteTitle}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;padding:40px;color:#333;background:#fff;line-height:1.6}
h1{color:#E91E63;border-bottom:3px solid #E91E63;padding-bottom:15px;margin-bottom:25px;font-size:28px;font-weight:bold}
.content{margin:25px 0;white-space:pre-wrap;font-size:16px;line-height:1.8;color:#222}
.metadata{margin-top:40px;padding-top:20px;border-top:2px solid #e0e0e0;font-size:13px;color:#666}
.metadata p{margin:8px 0}
.attachments{margin-top:25px;padding:15px;background:#f5f5f5;border-radius:8px;border-left:4px solid #E91E63}
.attachments strong{color:#E91E63;display:block;margin-bottom:10px}
.attachment-item{margin:8px 0;padding:5px 0;color:#444}
</style>
</head>
<body>
<h1>${noteTitle}</h1>
<div class="content">${noteContent}</div>
${attachmentsHtml}
${voiceNotesHtml}
<div class="metadata">
<p><strong>Created:</strong> ${createdDate}</p>
${updatedDate ? `<p><strong>Updated:</strong> ${updatedDate}</p>` : ''}
</div>
</body>
</html>`;

      // Validate HTML content
      if (!htmlContent || htmlContent.length < 100) {
        console.error('Invalid HTML content generated');
        Alert.alert('Error', 'Failed to generate PDF content. Please try again.');
        return;
      }

      // Ensure HTML starts with DOCTYPE
      if (!htmlContent.trim().startsWith('<!DOCTYPE')) {
        console.error('HTML does not start with DOCTYPE');
        Alert.alert('Error', 'PDF generation failed. Please try again.');
        return;
      }

      console.log('=== PDF Export Debug ===');
      console.log('Note ID:', note.id);
      console.log('Note Title:', noteTitle);
      console.log('Note Content Length:', noteContent.length);
      console.log('HTML Content Length:', htmlContent.length);
      console.log('HTML starts with DOCTYPE:', htmlContent.trim().startsWith('<!DOCTYPE'));
      console.log('HTML preview (first 200 chars):', htmlContent.substring(0, 200));

      // Ensure HTML is properly formatted and complete
      const cleanHtml = htmlContent.trim();
      
      if (!cleanHtml || cleanHtml.length < 100) {
        Alert.alert('Error', 'Invalid HTML content generated. Please try again.');
        return;
      }

      // Verify the HTML actually contains our note content
      if (!cleanHtml.includes(noteTitle) || !cleanHtml.includes(noteContent.substring(0, Math.min(50, noteContent.length)))) {
        console.error('HTML verification failed - content not found in HTML');
        Alert.alert('Error', 'Failed to generate PDF content. Please try again.');
        return;
      }

      // Generate PDF directly from HTML string
      // Critical: Only pass the html property - any other options might cause screen capture
      console.log('=== Generating PDF ===');
      console.log('HTML length:', cleanHtml.length);
      console.log('HTML contains title:', cleanHtml.includes(noteTitle));
      console.log('HTML contains content:', cleanHtml.includes(noteContent.substring(0, 50)));
      console.log('HTML first 100 chars:', cleanHtml.substring(0, 100));
      
      // Generate PDF with ONLY the html property
      const printResult = await Print.printToFileAsync({
        html: cleanHtml,
      });
      
      const uri = printResult.uri;
      
      if (!uri) {
        throw new Error('PDF generation failed - no URI returned');
      }

      console.log('PDF generated successfully at:', uri);
      console.log('=== End PDF Export Debug ===');

      // Share the PDF file directly
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: `Export ${note.title || 'Untitled Note'}`,
        });
        Alert.alert('Success', 'PDF exported and shared successfully!');
      } else {
        Alert.alert('Success', `PDF generated at: ${uri}`);
      }

      setOpenMenuId(null);
    } catch (error: any) {
      console.error('Error exporting to PDF:', error);
      Alert.alert(
        'Export Error',
        error.message || 'Failed to export note to PDF. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const formatDate = (timestamp: number) => {
    try {
      if (!timestamp || isNaN(timestamp)) {
        return '';
      }
      const date = new Date(timestamp);
      if (isNaN(date.getTime())) {
        return '';
      }
      const now = new Date();
      const diff = now.getTime() - date.getTime();
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));

      if (days === 0) {
        return 'Today';
      } else if (days === 1) {
        return 'Yesterday';
      } else if (days < 7) {
        return `${days} days ago`;
      } else {
        return date.toLocaleDateString() || '';
      }
    } catch (error) {
      console.error('Error formatting date:', error);
      return '';
    }
  };

  const formatDateTime = (timestamp: number) => {
    try {
      if (!timestamp || isNaN(timestamp)) {
        return '';
      }
      const date = new Date(timestamp);
      if (isNaN(date.getTime())) {
        return '';
      }
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const noteDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      
      // Format time (12-hour format with AM/PM)
      const hours = date.getHours();
      const minutes = date.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours % 12 || 12;
      const displayMinutes = minutes.toString().padStart(2, '0');
      const timeString = `${displayHours}:${displayMinutes} ${ampm}`;
      
      // Format date
      if (noteDate.getTime() === today.getTime()) {
        // Today - show time only with "Today"
        return `Today at ${timeString}`;
      } else if (noteDate.getTime() === today.getTime() - 86400000) {
        // Yesterday
        return `Yesterday at ${timeString}`;
      } else {
        // Other dates - show full date and time
        const month = date.toLocaleDateString('en-US', { month: 'short' });
        const day = date.getDate();
        const year = date.getFullYear();
        const currentYear = now.getFullYear();
        
        if (year === currentYear) {
          return `${month} ${day} at ${timeString}`;
        } else {
          return `${month} ${day}, ${year} at ${timeString}`;
        }
      }
    } catch (error) {
      console.error('Error formatting date time:', error);
      return '';
    }
  };

  const renderNoteItem = ({ item }: { item: Note }) => {
    const colors = Colors[isDark ? 'dark' : 'light'];
    const preview = (item.content || '').substring(0, 100);
    const hasMore = (item.content || '').length > 100;
    const isMenuOpen = openMenuId === item.id;

    if (viewMode === 'grid') {
      return (
        <View style={[
          styles.noteCardGrid, 
          { 
            backgroundColor: isDark ? '#1E1E1E' : '#FFFFFF',
            borderTopWidth: isDark ? 0 : 3,
            borderTopColor: isDark ? 'transparent' : '#E0E0E0',
          },
          isMenuOpen && { zIndex: 10000, elevation: 25 }
        ]}>
          <View style={styles.noteHeaderGrid}>
            <View style={styles.titleRowGrid}>
              {item.isPinned && (
                <Ionicons name="pin" size={14} color={colors.tint} style={styles.pinIconGrid} />
              )}
              <ThemedText 
                type="defaultSemiBold" 
                style={[
                  styles.noteTitleGrid,
                  item.titleColor && { color: item.titleColor }
                ]} 
                numberOfLines={2}>
                {item.title || 'Untitled Note'}
              </ThemedText>
            </View>
            <View style={[styles.menuContainer, isMenuOpen && styles.menuContainerOpen]}>
              <TouchableOpacity
                onPress={(e) => {
                  if (viewMode === 'grid') {
                    // Measure the button position for Modal
                    e.currentTarget.measure((x, y, width, height, pageX, pageY) => {
                      const screenHeight = Dimensions.get('window').height;
                      const menuHeight = 280; // Approximate height of menu with all items
                      const buttonBottom = pageY + height;
                      const spaceBelow = screenHeight - buttonBottom;
                      const spaceAbove = pageY;
                      
                      // If not enough space below but enough space above, position menu above
                      const shouldPositionAbove = spaceBelow < menuHeight && spaceAbove > menuHeight;
                      
                      setMenuPosition({ 
                        x: pageX + width - 160, 
                        y: shouldPositionAbove ? pageY - menuHeight - 4 : pageY + height + 4,
                        isAbove: shouldPositionAbove
                      });
                      setSelectedNoteForMenu(item);
                      setOpenMenuId(item.id);
                    });
                  } else {
                    setOpenMenuId(isMenuOpen ? null : item.id);
                  }
                }}
                style={styles.menuButton}
                activeOpacity={0.7}>
                <Ionicons name="ellipsis-vertical" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity
            style={styles.gridCardContent}
            onPress={() => router.push(`/note-editor?id=${item.id}&mode=view`)}
            activeOpacity={0.7}>
            {item.content && (
              <ThemedText style={styles.notePreviewGrid} numberOfLines={3}>
                {preview || ''}
                {hasMore ? '...' : ''}
              </ThemedText>
            )}
            <View style={styles.gridFooter}>
              <View style={styles.gridDateRow}>
                {item.notificationEnabled && (
                  <Ionicons 
                    name="notifications" 
                    size={12} 
                    color={colors.tint} 
                    style={styles.alarmIconGrid}
                  />
                )}
                <ThemedText style={styles.noteDateGrid} numberOfLines={1}>
                  {formatDate(item.createdAt) || ''}
                </ThemedText>
              </View>
              {(item.attachments && item.attachments.length > 0) && (
                <View style={styles.attachmentIndicatorGrid}>
                  <Ionicons name="attach-outline" size={14} color={colors.icon} />
                  <ThemedText style={styles.attachmentCountGrid}>
                    {String(item.attachments.length)}
                  </ThemedText>
                </View>
              )}
            </View>
          </TouchableOpacity>
          {/* Menu dropdown is rendered in Modal for grid view to avoid z-index issues */}
        </View>
      );
    }

    // List view (existing code)
    return (
      <View style={[
        styles.noteCard, 
        { 
          backgroundColor: isDark ? '#1E1E1E' : '#FFFFFF',
          borderTopWidth: isDark ? 0 : 3,
          borderTopColor: isDark ? 'transparent' : '#E0E0E0',
        },
        isMenuOpen && { zIndex: 10007, elevation: 31 }
      ]}>
        <View style={styles.noteHeader}>
          <View style={styles.noteTitleContainer}>
            <View style={styles.titleRow}>
              {item.isPinned && (
                <Ionicons name="pin" size={16} color={colors.tint} style={styles.pinIcon} />
              )}
              <ThemedText 
                type="defaultSemiBold" 
                style={[
                  styles.noteTitle,
                  item.titleColor && { color: item.titleColor }
                ]}>
                {item.title || 'Untitled Note'}
              </ThemedText>
            </View>
            <View style={styles.dateTimeContainer}>
              <View style={styles.dateTimeRow}>
                {item.notificationEnabled && (
                  <Ionicons 
                    name="notifications" 
                    size={14} 
                    color={colors.tint} 
                    style={styles.alarmIcon}
                  />
                )}
                <ThemedText style={styles.noteDate}>
                  Created: {formatDateTime(item.createdAt)}
                </ThemedText>
              </View>
              {item.updatedAt !== item.createdAt && (
                <ThemedText style={styles.noteDateUpdated}>
                  Updated: {formatDateTime(item.updatedAt)}
                </ThemedText>
              )}
            </View>
          </View>
          <View style={[styles.menuContainer, isMenuOpen && styles.menuContainerOpen]}>
            <TouchableOpacity
              onPress={(e) => {
                if (viewMode === 'list') {
                  // Measure the button position for Modal
                  e.currentTarget.measure((x, y, width, height, pageX, pageY) => {
                    const screenHeight = Dimensions.get('window').height;
                    const menuHeight = 280; // Approximate height of menu with all items
                    const buttonBottom = pageY + height;
                    const spaceBelow = screenHeight - buttonBottom;
                    const spaceAbove = pageY;
                    
                    // If not enough space below but enough space above, position menu above
                    const shouldPositionAbove = spaceBelow < menuHeight && spaceAbove > menuHeight;
                    
                    setMenuPosition({ 
                      x: pageX + width - 160, 
                      y: shouldPositionAbove ? pageY - menuHeight - 4 : pageY + height + 4,
                      isAbove: shouldPositionAbove
                    });
                    setSelectedNoteForMenu(item);
                    setOpenMenuId(item.id);
                  });
                } else {
                  setOpenMenuId(isMenuOpen ? null : item.id);
                }
              }}
              style={styles.menuButton}
              activeOpacity={0.7}>
              <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
        {item.content && (
          <ThemedText style={styles.notePreview} numberOfLines={2}>
            {preview || ''}
            {hasMore ? '...' : ''}
          </ThemedText>
        )}
        {item.attachments && item.attachments.length > 0 && (
          <View style={styles.attachmentIndicator}>
            <Ionicons name="attach-outline" size={16} color={colors.icon} />
            <ThemedText style={styles.attachmentCount}>
              {item.attachments.length} file{item.attachments.length > 1 ? 's' : ''}
            </ThemedText>
          </View>
        )}
        <View style={styles.cardActions}>
          <TouchableOpacity
            onPress={() => router.push(`/note-editor?id=${item.id}&mode=view`)}
            style={[
              styles.viewButton,
              { backgroundColor: isDark ? '#424242' : '#E0E0E0' }
            ]}
            activeOpacity={0.7}>
            <ThemedText style={[
              styles.viewButtonText,
              { color: isDark ? '#FFFFFF' : '#333333' }
            ]}>View</ThemedText>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const colors = Colors[isDark ? 'dark' : 'light'];

  return (
    <ThemedView style={styles.container}>
      <View style={{ flex: 1 }}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#333' : '#E0E0E0', paddingTop: Math.max(insets.top, 60) }]}>
        <ThemedText type="title" style={styles.headerTitle}>
          {showArchived ? 'Archived Notes' : 'My Notes'}
        </ThemedText>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setShowArchived(!showArchived)}
            style={styles.archiveButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons
              name={showArchived ? 'archive' : 'archive-outline'}
              size={24}
              color={showArchived ? colors.tint : colors.icon}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleViewModeChange(viewMode === 'list' ? 'grid' : 'list')}
            style={styles.viewModeButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons
              name={viewMode === 'list' ? 'grid-outline' : 'list-outline'}
              size={24}
              color={colors.tint}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={toggleTheme}
            style={styles.themeButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons
              name={isDark ? 'sunny-outline' : 'moon-outline'}
              size={24}
              color={colors.tint}
            />
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.searchContainer, { backgroundColor: isDark ? '#1E1E1E' : '#F5F5F5' }]}>
        <Ionicons name="search-outline" size={20} color={colors.icon} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search notes..."
          placeholderTextColor={colors.icon}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchQuery('')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close-circle" size={20} color={colors.icon} />
          </TouchableOpacity>
        )}
      </View>

      {/* Modal for both list and grid view menu */}
      <Modal
        visible={(viewMode === 'grid' || viewMode === 'list') && openMenuId !== null && menuPosition !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setOpenMenuId(null);
          setMenuPosition(null);
          setSelectedNoteForMenu(null);
        }}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => {
            setOpenMenuId(null);
            setMenuPosition(null);
            setSelectedNoteForMenu(null);
          }}>
          {menuPosition && selectedNoteForMenu && (
            <View
              style={[
                styles.menuDropdownModal,
                {
                  top: menuPosition.y,
                  left: Math.max(8, Math.min(menuPosition.x, Dimensions.get('window').width - 168)),
                  backgroundColor: isDark ? '#2C2C2C' : '#FFFFFF',
                  ...(menuPosition.isAbove && { bottom: undefined }),
                }
              ]}>
              <Pressable
                onPress={() => {
                  setOpenMenuId(null);
                  setMenuPosition(null);
                  handleShareNote(selectedNoteForMenu);
                  setSelectedNoteForMenu(null);
                }}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && { opacity: 0.7 }
                ]}>
                <Ionicons name="share-outline" size={18} color={colors.tint} style={styles.menuIcon} />
                <ThemedText style={styles.menuItemText}>Share</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (selectedNoteForMenu) {
                    setOpenMenuId(null);
                    setMenuPosition(null);
                    handleExportToPDF(selectedNoteForMenu);
                    setSelectedNoteForMenu(null);
                  }
                }}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && { opacity: 0.7 }
                ]}>
                <Ionicons name="document-text-outline" size={18} color={colors.tint} style={styles.menuIcon} />
                <ThemedText style={styles.menuItemText}>Export to PDF</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  console.log('Export to Docs button pressed');
                  if (selectedNoteForMenu) {
                    console.log('Selected note:', selectedNoteForMenu.id, selectedNoteForMenu.title);
                    // Freeze the note value before clearing state
                    const noteToExport = selectedNoteForMenu;
                    setOpenMenuId(null);
                    setMenuPosition(null);
                    setSelectedNoteForMenu(null);
                    // Call the export function after state is cleared
                    handleExportToDocs(noteToExport).catch((error) => {
                      console.error('Error in handleExportToDocs:', error);
                    });
                  } else {
                    console.error('No note selected for export');
                  }
                }}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && { opacity: 0.7 }
                ]}>
                <Ionicons name="document-outline" size={18} color={colors.tint} style={styles.menuIcon} />
                <ThemedText style={styles.menuItemText}>Export to Docs</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setOpenMenuId(null);
                  setMenuPosition(null);
                  handleTogglePin(selectedNoteForMenu);
                  setSelectedNoteForMenu(null);
                }}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && { opacity: 0.7 }
                ]}>
                <Ionicons 
                  name={selectedNoteForMenu.isPinned ? "pin" : "pin-outline"} 
                  size={18} 
                  color={colors.tint} 
                  style={styles.menuIcon} 
                />
                <ThemedText style={styles.menuItemText}>
                  {selectedNoteForMenu.isPinned ? 'Unpin' : 'Pin'}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setOpenMenuId(null);
                  setMenuPosition(null);
                  toggleArchive(selectedNoteForMenu.id);
                  setSelectedNoteForMenu(null);
                  Alert.alert(
                    'Success',
                    selectedNoteForMenu.isArchived 
                      ? 'Note unarchived successfully' 
                      : 'Note archived successfully'
                  );
                }}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && { opacity: 0.7 }
                ]}>
                <Ionicons 
                  name={selectedNoteForMenu.isArchived ? "archive" : "archive-outline"} 
                  size={18} 
                  color={colors.tint} 
                  style={styles.menuIcon} 
                />
                <ThemedText style={styles.menuItemText}>
                  {selectedNoteForMenu.isArchived ? 'Unarchive' : 'Archive'}
                </ThemedText>
              </Pressable>
              <View style={[styles.menuDivider, { backgroundColor: isDark ? '#404040' : '#E0E0E0' }]} />
              <Pressable
                onPress={() => {
                  // ✅ Freeze the value BEFORE clearing state
                  const noteToDelete = selectedNoteForMenu;

                  setOpenMenuId(null);
                  setMenuPosition(null);
                  // ❌ DO NOT clear selectedNoteForMenu yet

                  Alert.alert(
                    'Delete Note',
                    `Are you sure you want to delete "${noteToDelete.title || 'Untitled'}"?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: async () => {
                          try {
                            await deleteNote(noteToDelete.id);

                            // ✅ clear AFTER delete
                            setSelectedNoteForMenu(null);
                          } catch (error) {
                            console.error('Error deleting note:', error);
                            Alert.alert('Error', 'Failed to delete note.');
                          }
                        },
                      },
                    ],
                    { cancelable: true }
                  );
                }}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && { opacity: 0.7 },
                ]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="trash-outline" size={18} color="#FF3B30" />
                <ThemedText style={{ color: '#FF3B30' }}>Delete</ThemedText>
              </Pressable>
            </View>
          )}
        </Pressable>
      </Modal>
      
      {filteredNotes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons
            name={searchQuery ? 'search-outline' : 'document-text-outline'}
            size={64}
            color={colors.icon}
          />
          <ThemedText style={styles.emptyText}>
            {searchQuery ? 'No notes found' : 'No notes yet'}
          </ThemedText>
          <ThemedText style={styles.emptySubtext}>
            {searchQuery
              ? 'Try a different search term'
              : 'Tap the + button to create your first note'}
          </ThemedText>
        </View>
      ) : (
        <FlatList
          key={viewMode}
          data={filteredNotes}
          renderItem={renderNoteItem}
          keyExtractor={(item) => item.id}
          numColumns={viewMode === 'grid' ? 2 : 1}
          contentContainerStyle={[
            viewMode === 'grid' ? styles.gridContent : styles.listContent,
            { paddingBottom: 60 + 50 + Math.max(insets.bottom, 8) } // Footer + Banner (~50px) + safe area so last note is fully visible above ad
          ]}
          showsVerticalScrollIndicator={true}
          removeClippedSubviews={false}
          onScrollBeginDrag={() => setOpenMenuId(null)}
          columnWrapperStyle={viewMode === 'grid' ? styles.gridRow : undefined}
          style={styles.container}
          nestedScrollEnabled={true}
        />
      )}

      {/* Custom Delete Confirmation Modal */}
      <Modal
        visible={deleteConfirmModal.visible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDeleteConfirmModal({ visible: false, note: null })}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setDeleteConfirmModal({ visible: false, note: null })}>
          <Pressable
            style={[
              styles.deleteConfirmModal,
              { backgroundColor: isDark ? '#2C2C2C' : '#FFFFFF' }
            ]}
            onPress={(e) => e.stopPropagation()}>
            <ThemedText type="defaultSemiBold" style={styles.deleteConfirmTitle}>
              Delete Note
            </ThemedText>
            <ThemedText style={styles.deleteConfirmMessage}>
              Are you sure you want to delete "{deleteConfirmModal.note?.title || 'Untitled'}"?
            </ThemedText>
            <View style={styles.deleteConfirmButtons}>
              <Pressable
                onPress={() => setDeleteConfirmModal({ visible: false, note: null })}
                style={[styles.deleteConfirmButton, styles.deleteCancelButton]}>
                <ThemedText style={[styles.deleteConfirmButtonText, { color: '#333333' }]}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (deleteConfirmModal.note) {
                    try {
                      console.log('Delete confirmed, deleting note:', deleteConfirmModal.note.id);
                      console.log('Calling deleteNote with id:', deleteConfirmModal.note.id);
                      await deleteNote(deleteConfirmModal.note.id);
                      console.log('Note deleted successfully, id was:', deleteConfirmModal.note.id);
                      setDeleteConfirmModal({ visible: false, note: null });
                    } catch (error) {
                      console.error('Error deleting note:', error);
                      Alert.alert('Error', 'Failed to delete note.');
                    }
                  }
                }}
                style={[styles.deleteConfirmButton, styles.deleteConfirmButtonDanger]}>
                <ThemedText style={[styles.deleteConfirmButtonText, { color: '#FFFFFF' }]}>Delete</ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Share Confirmation Modal */}
      <Modal
        visible={shareModal.visible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShareModal({ visible: false, note: null })}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShareModal({ visible: false, note: null })}>
          <Pressable
            style={[
              styles.deleteConfirmModal,
              { backgroundColor: isDark ? '#2C2C2C' : '#FFFFFF' }
            ]}
            onPress={(e) => e.stopPropagation()}>
            <ThemedText type="defaultSemiBold" style={styles.deleteConfirmTitle}>
              Share Note
            </ThemedText>
            <ThemedText style={styles.deleteConfirmMessage}>
              Share "{shareModal.note?.title || 'Untitled'}" with other apps?
            </ThemedText>
            <View style={styles.deleteConfirmButtons}>
              <Pressable
                onPress={() => setShareModal({ visible: false, note: null })}
                style={[styles.deleteConfirmButton, styles.deleteCancelButton]}>
                <ThemedText style={[styles.deleteConfirmButtonText, { color: '#333333' }]}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (shareModal.note) {
                    executeShare(shareModal.note);
                  }
                }}
                style={[styles.deleteConfirmButton, { backgroundColor: isDark ? '#E91E63' : '#E91E63' }]}>
                <ThemedText style={[styles.deleteConfirmButtonText, { color: '#FFFFFF' }]}>Share</ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <TouchableOpacity
        style={[
          styles.fab,
          { 
            backgroundColor: '#E91E63',
            bottom: 60 + Math.max(insets.bottom, 8), // Footer height (~40px) + spacing (20px) + safe area
          },
        ]}
        onPress={() => router.push('/note-editor')}
        activeOpacity={0.8}>
        <Ionicons 
          name="add" 
          size={28} 
          color="#FFFFFF" 
        />
      </TouchableOpacity>
      </View>
      <View style={{ marginBottom: 60 + Math.max(insets.bottom, 8) }}>
        {BannerAdComponent ? <BannerAdComponent /> : null}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60, // Base padding, will be overridden with safe area insets
    paddingBottom: 20,
    borderBottomWidth: 1,
  },
  headerTitle: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 16,
  },
  archiveButton: {
    padding: 4,
  },
  viewModeButton: {
    padding: 4,
  },
  themeButton: {
    padding: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  listContent: {
    padding: 20,
    paddingBottom: 100, // Base padding, will be overridden with safe area insets
  },
  gridContent: {
    padding: 12,
    paddingBottom: 100, // Base padding, will be overridden with safe area insets
    overflow: 'visible',
  },
  gridRow: {
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    overflow: 'visible',
  },
  noteCard: {
    padding: 16,
    marginBottom: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'visible',
    position: 'relative',
  },
  noteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
    overflow: 'visible',
  },
  noteTitleContainer: {
    flex: 1,
    marginRight: 8,
    overflow: 'visible',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pinIcon: {
    marginRight: 2,
  },
  noteTitle: {
    marginBottom: 4,
    flex: 1,
  },
  dateTimeContainer: {
    marginTop: 4,
    flexDirection: 'column',
    gap: 4,
  },
  dateTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  alarmIcon: {
    marginRight: 2,
  },
  noteDate: {
    fontSize: 12,
    opacity: 0.8,
  },
  noteDateUpdated: {
    fontSize: 12,
    opacity: 0.7,
  },
  notePreview: {
    fontSize: 14,
    opacity: 0.8,
    lineHeight: 20,
  },
  attachmentIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  attachmentCount: {
    fontSize: 12,
    opacity: 0.6,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    zIndex: 0,
    elevation: 0,
  },
  viewButton: {
    width: '100%',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  viewButtonText: {
    fontWeight: '600',
    fontSize: 14,
  },
  menuContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  menuContainerOpen: {
    zIndex: 10006,
    elevation: 30,
  },
  menuButton: {
    padding: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuDropdown: {
    position: 'absolute',
    top: 40,
    right: 8,
    minWidth: 160,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 25,
    zIndex: 10008,
    paddingVertical: 4,
  },
  menuDropdownGrid: {
    zIndex: 10003,
    elevation: 30,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 44,
    width: '100%',
  },
  menuIcon: {
    marginRight: 12,
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '500',
  },
  menuDivider: {
    height: 1,
    marginVertical: 4,
    marginHorizontal: 8,
  },
  menuOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 997,
    backgroundColor: 'transparent',
    pointerEvents: 'box-none',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  menuDropdownModal: {
    position: 'absolute',
    minWidth: 160,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 15,
    paddingVertical: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    opacity: 0.6,
    textAlign: 'center',
  },
  noteCardGrid: {
    flex: 1,
    padding: 12,
    margin: 4,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'visible',
    minHeight: 160,
    maxWidth: '48%',
    zIndex: 1,
    flexDirection: 'column',
  },
  noteHeaderGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
    overflow: 'visible',
  },
  titleRowGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    flex: 1,
    marginRight: 4,
  },
  pinIconGrid: {
    marginTop: 2,
  },
  noteTitleGrid: {
    fontSize: 14,
    flex: 1,
    lineHeight: 18,
  },
  notePreviewGrid: {
    fontSize: 12,
    opacity: 0.8,
    lineHeight: 16,
    marginBottom: 8,
    minHeight: 48,
  },
  gridFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 'auto',
    paddingTop: 8,
  },
  gridDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  alarmIconGrid: {
    marginRight: 2,
  },
  noteDateGrid: {
    fontSize: 10,
    opacity: 0.6,
  },
  attachmentIndicatorGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  attachmentCountGrid: {
    fontSize: 10,
    opacity: 0.6,
  },
  gridCardContent: {
    flex: 1,
    justifyContent: 'space-between',
    minHeight: 100,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 1000,
  },
  deleteConfirmModal: {
    width: '80%',
    maxWidth: 400,
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 20,
    zIndex: 10004,
  },
  deleteConfirmTitle: {
    fontSize: 20,
    marginBottom: 12,
  },
  deleteConfirmMessage: {
    fontSize: 16,
    marginBottom: 20,
    opacity: 0.8,
  },
  deleteConfirmButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  deleteConfirmButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  deleteCancelButton: {
    backgroundColor: '#E0E0E0',
  },
  deleteConfirmButtonDanger: {
    backgroundColor: '#FF3B30',
  },
  deleteConfirmButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
