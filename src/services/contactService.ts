import * as Contacts from 'expo-contacts';

export const requestPermissions = async (): Promise<boolean> => {
    const { status } = await Contacts.requestPermissionsAsync();
    return status === 'granted';
};

export const addContact = async (name: string, phoneNumber: string): Promise<string | null> => {
    try {
        const contact: Contacts.Contact = {
            contactType: Contacts.ContactTypes.Person,
            name: name,
            firstName: name,
            phoneNumbers: [
                {
                    label: 'mobile',
                    number: phoneNumber,
                    id: '1', // Placeholder
                    digits: phoneNumber,
                    countryCode: '',
                },
            ],
        } as any; // Use simple cast to avoid exhaustive property matching
        const contactId = await Contacts.addContactAsync(contact);
        return contactId;
    } catch (error) {
        console.error('Error adding contact:', error);
        return null;
    }
};
