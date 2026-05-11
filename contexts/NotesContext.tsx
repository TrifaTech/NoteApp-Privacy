
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface FileAttachment {
  id: string;
  name: string;
  uri: string;
  type: string;
  size?: number;
}

export interface VoiceNote {
  id: string;
  uri: string;
  duration?: number;
  createdAt: number;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  attachments?: FileAttachment[];
  voiceNotes?: VoiceNote[];
  createdAt: number;
  updatedAt: number;
  isPinned?: boolean;
  viewFontSize?: number;
  viewFontStyle?: 'normal' | 'italic';
  viewFontWeight?: 'normal' | 'bold';
  alarmDate?: number; // Timestamp for when the alarm should trigger (deprecated)
  notificationId?: string; // ID of the scheduled notification
  alarmSound?: string; // URI of the custom alarm sound file (deprecated)
  notificationEnabled?: boolean; // Whether notification icon is enabled for this note
  persistentNotificationId?: string; // ID of the persistent notification icon
  titleColor?: string; // Random color assigned to the note title
  isArchived?: boolean; // Whether the note is archived
}

interface NotesContextType {
  notes: Note[];
  addNote: (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateNote: (id: string, note: Partial<Note>) => void;
  deleteNote: (id: string) => Promise<void>;
  getNote: (id: string) => Note | undefined;
  togglePin: (id: string) => void;
  toggleArchive: (id: string) => void;
}

const NotesContext = createContext<NotesContextType | undefined>(undefined);

const STORAGE_KEY = '@notes_app_notes';

export function NotesProvider({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load notes from storage on mount
  useEffect(() => {
    loadNotes();
  }, []);

  // Save notes to storage whenever notes change
  useEffect(() => {
    if (isLoaded) {
      saveNotes();
    }
  }, [notes, isLoaded]);

  // Generate a random color for note titles
  const generateRandomColor = (): string => {
    const colors = [
      '#E91E63', // Pink
      '#9C27B0', // Purple
      '#673AB7', // Deep Purple
      '#3F51B5', // Indigo
      '#2196F3', // Blue
      '#03A9F4', // Light Blue
      '#00BCD4', // Cyan
      '#009688', // Teal
      '#4CAF50', // Green
      '#8BC34A', // Light Green
      '#CDDC39', // Lime
      '#FFC107', // Amber
      '#FF9800', // Orange
      '#FF5722', // Deep Orange
      '#795548', // Brown
      '#607D8B', // Blue Grey
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  };

  const loadNotes = async () => {
    try {
      const storedNotes = await AsyncStorage.getItem(STORAGE_KEY);
      if (storedNotes) {
        const parsedNotes = JSON.parse(storedNotes);
        // Assign colors to old notes that don't have one
        const notesWithColors = parsedNotes.map((note: Note) => ({
          ...note,
          titleColor: note.titleColor || generateRandomColor(),
        }));
        setNotes(notesWithColors);
      }
    } catch (error) {
      console.error('Error loading notes:', error);
    } finally {
      setIsLoaded(true);
    }
  };

  const saveNotes = async () => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch (error) {
      console.error('Error saving notes:', error);
    }
  };

  const addNote = (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt' | 'titleColor'>) => {
    const newNote: Note = {
      ...note,
      id: Date.now().toString(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      titleColor: generateRandomColor(), // Assign random color to new notes
    };
    setNotes((prevNotes) => [newNote, ...prevNotes]);
  };

  const updateNote = (id: string, updates: Partial<Note>) => {
    setNotes((prevNotes) =>
      prevNotes.map((note) =>
        note.id === id
          ? { ...note, ...updates, updatedAt: Date.now() }
          : note
      )
    );
  };

  const deleteNote = async (id: string) => {
    console.log('deleteNote called with id:', id);
    console.log('Current notes count:', notes.length);
    console.log('Notes before delete:', notes.map(n => ({ id: n.id, title: n.title })));
    
    // Compute the new notes first
    const updatedNotes = notes.filter(note => note.id !== id);
    
    console.log('Notes after filter:', updatedNotes.length);
    console.log('Updated notes:', updatedNotes.map(n => ({ id: n.id, title: n.title })));

    // Update the state
    setNotes(updatedNotes);
    console.log('State updated with setNotes');

    // Save the updated notes to AsyncStorage
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedNotes));
      console.log('Note saved to AsyncStorage successfully');
    } catch (e) {
      console.error('Failed to delete note from storage', e);
      throw e; // Re-throw to let caller know it failed
    }
  };

  const getNote = (id: string) => {
    return notes.find((note) => note.id === id);
  };

  const togglePin = (id: string) => {
    setNotes((prevNotes) =>
      prevNotes.map((note) =>
        note.id === id
          ? { ...note, isPinned: !note.isPinned, updatedAt: Date.now() }
          : note
      )
    );
  };

  const toggleArchive = (id: string) => {
    setNotes((prevNotes) =>
      prevNotes.map((note) =>
        note.id === id
          ? { ...note, isArchived: !note.isArchived, updatedAt: Date.now() }
          : note
      )
    );
  };

  return (
    <NotesContext.Provider
      value={{
        notes,
        addNote,
        updateNote,
        deleteNote,
        getNote,
        togglePin,
        toggleArchive,
      }}>
      {children}
    </NotesContext.Provider>
  );
}

export function useNotes() {
  const context = useContext(NotesContext);
  if (context === undefined) {
    throw new Error('useNotes must be used within a NotesProvider');
  }
  return context;
}
